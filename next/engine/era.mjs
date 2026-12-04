import {ERA_RULESET, ERA_VERSION, TECHS} from '../era-contracts.mjs';
                                                                                                                                    
                                                                     
import {polityRules} from '../gameplay/polity.mjs';
import {saveChecksum} from './depth.mjs';
import {forkPolityPort, polityEngine} from './polity.mjs';
                                                  
import {validatePolityCommand} from './polity-validation.mjs';
import {array, integer, record, requireValid} from './validation.mjs';

const FORMAT = 'aeon-era';
const MAX_BYTES = 7 * 1024 * 1024;
const MAX_KNOWLEDGE = 65_535;
const eras = ['foundations', 'regional', 'commonwealth', 'industrial', 'information']         ;
const achievements = ['stockpile', 'active-haul', 'working-claim', 'public-service', 'agreement', 'workshop-practice']         ;
const utf8 = new TextEncoder();

function canonical(value         )         {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function freeze   (value   )    {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function copy   (value   )    {
  return freeze(JSON.parse(canonical(value))     );
}

function member(value         , choices                   )          {
  return choices.some(choice => choice === value);
}

function distinctMembers(value         , choices                   )       {
  array(value, choices.length);
  requireValid(Object.getPrototypeOf(value) === Array.prototype &&
    value.every(item => member(item, choices)) && new Set(value).size === value.length,
    'Invalid or duplicate progression item.');
}

export function validateProgress(value         )                               {
  record(value, ['knowledge', 'era', 'technologies', 'achievements', 'objective']);
  requireValid(integer(value.knowledge, 0, MAX_KNOWLEDGE) && member(value.era, eras) &&
    (value.objective === 'ongoing' || value.objective === 'achieved'), 'Invalid progression counter, era or objective.');
  distinctMembers(value.technologies, TECHS);
  distinctMembers(value.achievements, achievements);
  const tech = value.technologies                         ;
  requireValid(!(tech.includes('guilds') || tech.includes('civil-charter')) ||
    tech.includes('granaries') || tech.includes('surveying'), 'Missing early prerequisite.');
  requireValid(!tech.includes('commons') || (tech.includes('guilds') && tech.includes('civil-charter')),
    'Missing Commons prerequisites.');
  requireValid(!tech.includes('public-health')||
    (tech.includes('commons')&&(value.achievements                     ).includes('public-service')),'Missing Public Health prerequisites.');
  requireValid(!tech.includes('paired-casting')||(tech.includes('commons')&&tech.includes('guilds')),'Missing Paired Casting prerequisites.');
  requireValid(!tech.includes('corridor-charter')||(tech.includes('commons')&&tech.includes('freight-scheduling')),'Missing Corridor Charter prerequisites.');
  requireValid(!tech.includes('workbench-plans')||(tech.includes('commons')&&tech.includes('paired-casting')),'Missing Workbench Plans prerequisites.');
  requireValid(!tech.includes('field-tools')||(tech.includes('granaries')&&tech.includes('freight-scheduling')),'Missing Field Tools prerequisites.');
  requireValid(!tech.includes('freight-scheduling')||(tech.includes('commons')&&tech.includes('paired-casting')&&(value.achievements                     ).includes('active-haul')),'Missing Freight Scheduling prerequisites.');
  const information=tech.includes('information-networks');
  const mature=['commonwealth','industrial','information'].includes(value.era);
  const industrial=tech.includes('industrial-logistics');
  requireValid(mature===tech.includes('commons')&&industrial===['industrial','information'].includes(value.era)&&information===(value.era==='information')&&
    (!industrial||tech.includes('freight-scheduling')&&value.objective==='achieved')&&
    (value.objective!=='achieved'||mature),'Invalid top era or objective.');
}

function validateCommand(value         )                              {
  if (value !== null && typeof value === 'object' && Object.getOwnPropertyDescriptor(value, 'type')?.value === 'research') {
    record(value, ['type', 'tech']);
    requireValid(member(value.tech, TECHS), 'Unknown technology.');
  } else {
    validatePolityCommand(value);
  }
}

function validateTransition(before             , after             , command            )       {
  requireValid(eras.indexOf(after.era) >= eras.indexOf(before.era) &&
    (before.objective !== 'achieved' || after.objective === 'achieved') &&
    before.achievements.every(item => after.achievements.includes(item)), 'Progression regressed.');
  const research = command.type === 'research';
  requireValid(after.technologies.length === before.technologies.length + Number(research) &&
    before.technologies.every(tech => after.technologies.includes(tech)) &&
    (!research || after.technologies.includes(command.tech)), 'Unexpected unlock transition.');
  if (research) {
    requireValid(after.knowledge < before.knowledge && after.achievements.length === before.achievements.length,
      'Research must spend knowledge and preserve achievements.');
  } else {
    const earned = after.knowledge - before.knowledge;
    const newAchievements = after.achievements.length - before.achievements.length;
    // A committed action can witness a milestone before the next season.
    requireValid(earned >= 0 && (command.type === 'advance' || earned <= newAchievements),
      'Only new milestones may award knowledge outside an advance.');
  }
}

function snapshot(world             , progress             )           {
  return Object.freeze({version: ERA_VERSION, ruleset: ERA_RULESET, world, progress});
}

function refusal(reason        )            {
  return Object.freeze({ok: false, reason});
}

function checkedRefusal(reason         )         {
  requireValid(typeof reason === 'string' && reason.trim() && reason.length <= 1024, 'Invalid progression refusal.');
  return reason;
}

function validateRules(rules             )       {
  requireValid(typeof rules?.initial === 'function' && typeof rules.canApply === 'function' &&
    typeof rules.research === 'function' && typeof rules.observe === 'function', 'Expected progression hooks.');
}

const eraForks = new WeakMap                                              ();

export function forkEraPort(source         , hooks                 )          {
  const fork = eraForks.get(source);
  requireValid(fork, 'Expected an engine-owned era port.');
  return fork(hooks);
}

function makePort(initial            , progress             , rules             , hooks                  )          {
  let world = initial;
  let current = snapshot(world.snapshot(), copy(progress));
  let busy = false;
  const observers = new Set                                     ();
  const handle          = Object.freeze({
    snapshot: () => current,
    submit(input            )            {
      if (busy) return refusal('A command is already in progress.');
      busy = true;
      let step = 'Command';
      let turn = current.world.turn;
      try {
        validateCommand(input);
        const command = copy(input);
        let nextWorld = world;
        let nextProgress         ;
        if (command.type === 'research') {
          step = 'Research';
          if (current.progress.technologies.includes(command.tech)) return refusal('Technology already researched.');
          const result = rules.research(current, command.tech);
          record(result, ['ok'], ['progress', 'reason']);
          if (result.ok === false) {
            record(result, ['ok', 'reason']);
            return refusal(checkedRefusal(result.reason));
          }
          record(result, ['ok', 'progress']);
          requireValid(result.ok === true, 'Invalid research result.');
          nextProgress = result.progress;
        } else {
          step = 'Capability gate';
          const blocked = rules.canApply(current, command);
          if (blocked !== undefined) return refusal(checkedRefusal(blocked));
          step = 'Polity draft';
          turn += Number(command.type === 'advance');
          nextWorld = forkPolityPort(world, hooks);
          const result = nextWorld.submit(command);
          if (!result.ok) return refusal(result.reason);
          step = 'Observation';
          nextProgress = rules.observe(current, result.state, command);
        }
        validateProgress(nextProgress);
        validateTransition(current.progress, nextProgress, command);
        const committed = snapshot(nextWorld.snapshot(), copy(nextProgress));
        world = nextWorld;
        current = committed;
        for (const observer of [...observers]) {
          try { observer(committed); } catch { /* A committed state remains final. */ }
        }
        return Object.freeze({ok: true, state: committed});
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message.slice(0, 1024) : 'Hook failed.';
        return refusal(step + ' at turn ' + turn + ': ' + detail);
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                     ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  eraForks.set(handle, nextHooks => makePort(world, current.progress, rules, nextHooks));
  return handle;
}

function pack(world        , progress             )         {
  const payload = canonical({format: FORMAT, version: ERA_VERSION, ruleset: ERA_RULESET, world, progress});
  const bytes = utf8.encode(payload);
  const header = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.byteLength + header.length - 1 <= MAX_BYTES, 'Era save exceeds the 7 MiB limit.');
  return header + payload.slice(1);
}

export const eraEngine            = Object.freeze({
  newGame(seed        , rules             )          {
    validateRules(rules);
    const world = polityEngine.newGame(seed, polityRules);
    const progress = rules.initial(world.snapshot());
    validateProgress(progress);
    requireValid(progress.era === 'foundations' && progress.technologies.length === 0 &&
      progress.achievements.length === 0, 'Expected an unresearched initial progression.');
    return makePort(world, progress, rules);
  },
  resume(bytes        , rules             )          {
    requireValid(typeof bytes === 'string' && bytes.length <= MAX_BYTES &&
      utf8.encode(bytes).byteLength <= MAX_BYTES, 'Era save exceeds the 7 MiB limit.');
    const envelope = JSON.parse(bytes)           ;
    record(envelope, ['checksum', 'format', 'version', 'ruleset', 'world', 'progress']);
    requireValid(envelope.format === FORMAT && envelope.version === ERA_VERSION &&
      envelope.ruleset === ERA_RULESET, 'Unsupported era save or ruleset.');
    const {world, progress} = envelope;
    requireValid(typeof world === 'string', 'Expected exact polity save bytes.');
    validateProgress(progress);
    requireValid(pack(world, progress) === bytes, 'Era save is noncanonical or its checksum does not match.');
    const restored = polityEngine.resume(world, polityRules);
    validateRules(rules);
    return makePort(restored, progress, rules);
  },
  encode(state          )         {
    record(state, ['version', 'ruleset', 'world', 'progress']);
    requireValid(state.version === ERA_VERSION && state.ruleset === ERA_RULESET, 'Unsupported era state or ruleset.');
    validateProgress(state.progress);
    return pack(polityEngine.encode(state.world), state.progress);
  },
});
