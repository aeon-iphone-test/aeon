                                                                            
import {REGION_RULESET, REGION_VERSION} from '../region-contracts.mjs';
                                                                                                                                                       
import {depthRules, singleTickSupplyRules, stateProblem, STORAGE_CAP} from '../gameplay/depth.mjs';
import {depthEngine, depthGeography, forkDepthPort, forkDepthWithStockDelta, saveChecksum} from './depth.mjs';
import {validateCivic, validateRegionCommand, validateRegionalSeason} from './region-validation.mjs';
import {array, integer, record, requireValid} from './validation.mjs';

const FORMAT = 'aeon-region';
const MAX_SAVE_BYTES = 4 * 1024 * 1024;
export const MAX_REGION_REPLAY = 512;
const utf8 = new TextEncoder();

function canonical(value         )         {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function seal   (value   )    {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) seal(child);
    Object.freeze(value);
  }
  return value;
}

function copy   (value   )    {
  return seal(JSON.parse(canonical(value))     );
}

function snapshot(base            , civic            )              {
  return Object.freeze({version: REGION_VERSION, ruleset: REGION_RULESET, base, civic});
}

function policy(command               )                          {
  return command.type === 'set-tax' || command.type === 'set-programs';
}

function refused(reason        )               {
  return Object.freeze({ok: false, reason});
}

function explain(stage        , turn        , cause         )               {
  const detail = cause instanceof Error ? cause.message : 'Hook failed.';
  return refused(stage + ' at turn ' + turn + ': ' + detail.slice(0, 1024));
}

function checkRules(rules             )       {
  requireValid(typeof rules?.initial === 'function' && typeof rules.revise === 'function' &&
    typeof rules.season === 'function', 'Expected regional rules.');
}

                                                                            
const regionForks = new WeakMap                                                                                                                                                                                                                                                             ();

/** Open a private draft at the current validated snapshot, with the original rules. */
export function forkRegionPort(source            )             {
  const fork = regionForks.get(source);
  requireValid(fork, 'Expected an engine-owned region port.');
  return fork();
}

/** External trade is a separate posting after the domestic season and report. */
export function forkRegionWithStockDelta(source            , posting              )             {
  const fork = regionForks.get(source);
  requireValid(fork, 'Expected an engine-owned region port.');
  return fork(posting);
}

/** A one-use treasury input for the next advance; the existing civic snapshot stays historical. */
export function forkRegionWithFiscalOpening(source            , opening        )             {
  const fork = regionForks.get(source);
  requireValid(fork && integer(opening, 0, 10_000), 'Invalid audited regional opening.');
  return fork(undefined, opening);
}

/** Stage an explicit and bounded production job in this region's next private draft only. */
export function forkRegionWithWorkshop(source           ,town       ,opening        )           {
  const fork=regionForks.get(source);
  requireValid(fork&&integer(town,1,10_000)&&(opening===undefined||integer(opening,0,10_000)),'Invalid regional workshop.');
  return fork(undefined,opening,town);
}

export function forkRegionWithProtectedMeals(source           ,opening        ,workshop        )           {
  return forkRegionWithLaborPolicies(source,opening,workshop,true,false);
}
export function forkRegionWithLaborPolicies(source           ,opening                 ,workshop                 ,
    meals        ,shifts        ,geographic=false,care=false,pairedTown        ,weatherFrom        ,headroom           )           {
  const fork=regionForks.get(source);
  requireValid(fork&&(opening===undefined||integer(opening,0,10_000))&&
    (workshop===undefined||integer(workshop,1,10_000)),'Invalid regional protected meals opening.');
  return fork(undefined,opening,workshop,meals,shifts,geographic,care,pairedTown,weatherFrom,headroom);
}

function port(initial           , initialCivic            , rules             , prepared = false, fiscalOpening         , initialWorkshop        , protectedMeals=false, guildShifts=false, geographicMigration=false, clinicRecovery=false,pairedTown        ,weatherFrom        ,headroom           )             {
  let workshop=initialWorkshop;
  let base = initial;
  let current = snapshot(base.snapshot(), prepared ? initialCivic : copy(initialCivic));
  let busy = false;
  const observers = new Set                                        ();

  const handle             = Object.freeze({
    snapshot: () => current,
    submit(command               )               {
      if (busy) return refused('A command is already in progress.');
      busy = true;
      let stage = 'Command';
      let turn = current.base.turn;
      try {
        validateRegionCommand(command);
        command = copy(command);
        let nextBase = base;
        let civic = current.civic;
        if (policy(command)) {
          stage = 'Civic revision';
          const result = rules.revise(civic, command);
          if (result && typeof result === 'object' && Object.hasOwn(result, 'reason')) {
            record(result, ['reason']);
            requireValid(typeof result.reason === 'string' && result.reason.trim() &&
              result.reason.length <= 1024, 'Invalid civic refusal.');
            return refused(stage + ' at turn ' + turn + ': ' + result.reason);
          }
          validateCivic(result, current.base);
          const expected = command.type === 'set-tax' ? {...civic, tax: command.band} :
            {...civic, priorities: command.priorities};
          requireValid(canonical(result) === canonical(expected), 'Revision changed data outside the requested policy.');
          civic = copy(result);
        } else {
          turn += Number(command.type === 'advance');
          stage = 'Physics';
          if((command.type==='reuse-reserve-road'||command.type==='reuse-workshop-road')&&!civic.report.deliveries.some(x=>x.route===command.route&&x.units===0&&x.signal==='destination-reserve'))
            return refused('An existing road must have closed idle with its destination reserve met.');
          nextBase = forkDepthPort(base, command.type==='advance'&&(workshop!==undefined||protectedMeals||guildShifts||geographicMigration||clinicRecovery||pairedTown!==undefined||weatherFrom!==undefined||headroom)?singleTickSupplyRules(workshop,protectedMeals,guildShifts,geographicMigration,clinicRecovery,pairedTown,weatherFrom,headroom):depthRules);
          const result = nextBase.submit(command);
          if (!result.ok) return refused(stage + ' at turn ' + turn + ': ' + result.reason);
          if (command.type === 'advance') {
            stage = 'Civic season';
            const openingCivic = fiscalOpening === undefined ? civic : Object.freeze({...civic, treasury: fiscalOpening});
            const nextCivic = rules.season(current.base, result.state, openingCivic, depthGeography);
            validateCivic(nextCivic, result.state, true);
            validateRegionalSeason(openingCivic, nextCivic);
            civic = copy(nextCivic);
            workshop=undefined;
          } else if (command.type === 'close-route'||command.type==='reuse-reserve-road'||command.type==='reuse-workshop-road') {
            // The previous route report is not a claim about closed or newly repurposed freight.
            const closed = command.route;
            const deliveries = civic.report.deliveries.filter(delivery => delivery.route !== closed);
            civic = copy({...civic, report: {...civic.report, deliveries}});
          }
        }
        const next = snapshot(nextBase.snapshot(), civic);
        base = nextBase;
        current = next;
        if (command.type === 'advance') fiscalOpening = undefined;
        for (const observer of [...observers]) {
          try {
            observer(next);
          } catch {
            // A subscriber cannot undo a committed combined snapshot.
          }
        }
        return Object.freeze({ok: true, state: next});
      } catch (cause) {
        return explain(stage, turn, cause);
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                        ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  // Regional submission always forks the underlying depth port before modifying it.
  regionForks.set(handle, (posting, opening, job, meals, shifts, geographic,care,pairedTown,weatherFrom,headroom) => {
    if (!posting) return port(base, current.civic, rules, true, opening ?? fiscalOpening, job, meals, shifts, geographic,care,pairedTown,weatherFrom,headroom);
    const next = forkDepthWithStockDelta(base, depthRules, posting.town, posting.good, posting.delta, STORAGE_CAP);
    const invalid = stateProblem(next.snapshot());
    requireValid(!invalid, invalid ?? 'Invalid external stock posting.');
    validateCivic(current.civic, next.snapshot());
    return port(next, current.civic, rules, true);
  });
  return handle;
}

function bounded(value         )                          {
  requireValid(typeof value === 'string' && value.length <= MAX_SAVE_BYTES &&
    utf8.encode(value).byteLength <= MAX_SAVE_BYTES, 'Regional save exceeds the 4 MiB limit.');
}

function envelope(canonicalBase        , civic            )         {
  // The base text comes only from the canonical depth encoder or its validated reader.
  // Embed it in its original field order rather than parse and sort its nested world again.
  const payload = '{"base":'+canonicalBase+',"civic":'+canonical(civic)+',"format":'+JSON.stringify(FORMAT)+
    ',"ruleset":'+JSON.stringify(REGION_RULESET)+',"version":'+REGION_VERSION+'}';
  const bytes = utf8.encode(payload);
  const header = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.byteLength + header.length - 1 <= MAX_SAVE_BYTES, 'Regional save exceeds the 4 MiB limit.');
  return header + payload.slice(1);
}

export const regionEngine               = Object.freeze({
  newGame(seed        , rules             )             {
    checkRules(rules);
    const base = depthEngine.newGame(seed, depthRules);
    const initial = rules.initial(base.snapshot());
    validateCivic(initial, base.snapshot(), true);
    return port(base, initial, rules);
  },
  resume(bytes        , rules             )             {
    bounded(bytes);
    const data = JSON.parse(bytes)           ;
    record(data, ['format', 'version', 'ruleset', 'base', 'civic', 'checksum']);
    requireValid(data.format === FORMAT && data.version === REGION_VERSION &&
      data.ruleset === REGION_RULESET, 'Unsupported regional save or ruleset.');
    const baseText=canonical(data.base);
    const base = depthEngine.resume(baseText, depthRules);
    validateCivic(data.civic, base.snapshot());
    requireValid(envelope(baseText,data.civic) === bytes, 'Regional save is noncanonical or its checksum does not match.');
    checkRules(rules);
    return port(base, data.civic, rules);
  },
  encode(state             )         {
    record(state, ['version', 'ruleset', 'base', 'civic']);
    requireValid(state.version === REGION_VERSION && state.ruleset === REGION_RULESET, 'Unsupported regional state or ruleset.');
    const base = depthEngine.encode(state.base);
    validateCivic(state.civic, state.base);
    return envelope(base,state.civic);
  },
});

                                         
               
               
                                         
   

/** Compare two independent ports in lockstep and stop at the first divergent stage. */
export function firstRegionDivergence(expected            , actual            ,
    commands                          )                               {
  array(commands, MAX_REGION_REPLAY);
  requireValid(Object.getPrototypeOf(commands) === Array.prototype, 'Expected an ordinary command array.');
  for (const command of commands) validateRegionCommand(command);
  let lastLeft                                 ;
  let lastRight                                 ;
  const forward = (step        )                               => {
    const left = expected.snapshot();
    const right = actual.snapshot();
    const {world: leftWorld, ...leftBase} = left.base;
    const {world: rightWorld, ...rightBase} = right.base;
    if (leftWorld !== lastLeft || rightWorld !== lastRight) {
      if (leftWorld !== rightWorld && canonical(leftWorld) !== canonical(rightWorld))
        return {step, turn: left.base.turn, stage: 'physics'};
      lastLeft = leftWorld;
      lastRight = rightWorld;
    }
    if (canonical(leftBase) !== canonical(rightBase)) return {step, turn: left.base.turn, stage: 'physics'};
    if (canonical(left.civic) !== canonical(right.civic)) return {step, turn: left.base.turn, stage: 'civic'};
  };
  const initial = forward(0);
  if (initial) return initial;
  for (const [index, command] of commands.entries()) {
    const left = expected.submit(command);
    const right = actual.submit(command);
    if (left.ok !== right.ok || (!left.ok && !right.ok && left.reason !== right.reason)) {
      const label = !left.ok ? left.reason : !right.ok ? right.reason : '';
      const stage = label.startsWith('Civic ') ? 'civic' : label.startsWith('Physics ') ? 'physics' : 'command';
      const completed = left.ok ? left.state.base.turn : right.ok ? right.state.base.turn :
        expected.snapshot().base.turn + Number(command.type === 'advance');
      return {step: index + 1, turn: completed, stage};
    }
    const different = forward(index + 1);
    if (different) return different;
  }
}
