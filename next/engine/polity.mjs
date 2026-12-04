import {readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {withSeasonalCraft} from '../gameplay/seasonal-craft.mjs';
import {validateIndustrialDelivery} from './industrial-delivery-planner.mjs';
import {withIndustrialOrder} from '../gameplay/industrial-order-scope.mjs';
import {withSpareFreight} from '../gameplay/spare-freight.mjs';
import {fieldUseSettled} from './rival-field-use.mjs';
import {STOCK} from '../depth-contracts.mjs';
                                                     
import {CLAIM_LIFETIME, MAX_AI_ACTIONS, POLITY_RULESET, POLITY_VERSION} from '../polity-contracts.mjs';
                                                                                                                                                                                         
                                                        
import {regionRules} from '../gameplay/region.mjs';
import {saveChecksum} from './depth.mjs';
import {forkRegionPort, forkRegionWithFiscalOpening, forkRegionWithStockDelta, forkRegionWithWorkshop, forkRegionWithLaborPolicies, regionEngine} from './region.mjs';
import {conflict, political, REALM_IDS, validatePolityCommand, validateProposals, validateRelations, validateResolution, validateShared, validateTurnRelations} from './polity-validation.mjs';
import {array, integer, MAX_SEED, record, requireValid} from './validation.mjs';

const FORMAT = 'aeon-polity';
const MAX_BYTES = 6 * 1024 * 1024;
const names = ['Player', 'River League', 'Highland Council']         ;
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

function ordered(relations                     )                      {
  return copy([...relations].sort((a, b) => a.a - b.a || a.b - b.b));
}

function refused(reason        )               {
  return Object.freeze({ok: false, reason});
}

function checkPolitics(politics          )       {
  requireValid(typeof politics?.initialRelations === 'function' && typeof politics.propose === 'function' &&
    typeof politics.resolve === 'function' && typeof politics.afterTurn === 'function', 'Expected politics hooks.');
}

function realmSnapshots(ports                       , realmNames                   )                        {
  return Object.freeze(REALM_IDS.map((id, index) =>
    Object.freeze({id, name: realmNames[index], state: ports[index].snapshot()})));
}

function resolve(politics          , state             , realm         , command                  )               {
  const result = politics.resolve(state, realm, command);
  record(result, ['ok'], ['reason', 'claims', 'relations']);
  if (result.ok === false) {
    record(result, ['ok', 'reason']);
    requireValid(typeof result.reason === 'string' && result.reason.trim() && result.reason.length <= 1024,
      'Malformed political refusal.');
    return refused(result.reason);
  }
  record(result, ['ok', 'claims', 'relations']);
  requireValid(result.ok === true, 'Malformed political result.');
  const proposed = {...state, claims: result.claims, relations: result.relations}               ;
  validateShared(proposed);
  validateResolution(state, proposed, realm, command);
  return {ok: true, state: Object.freeze({...state, claims: copy([...proposed.claims].sort((a, b) => a.tile - b.tile)),
    relations: ordered(proposed.relations)})};
}

                                         
               
                 
                                              
                 
   
const latest = new WeakMap                                         ();

/** Diagnostic details for the last submission, kept outside authoritative state. */
export function polityDiagnostics(port            )                              {
  return latest.get(port) ?? Object.freeze([]);
}

                                                                         
                                            
                                                 
                                               
                 
                
                                 
   
                                                                                       
/** Two distinct endpoint pairs may post atomically; payment is the caller's responsibility. */
                                                                                                               

                                  
                      
                              
                                                           
                            
                                      
                      
                                                           
                                  
                                            
                                                    
                                                                               
                                                                                                                                     
                                                                                     
                                                                                         
 

const polityForks = new WeakMap                                                     ();

/** Fork an engine-owned committed world without round-tripping its save. */
export function forkPolityPort(source            , hooks                  )             {
  const fork = polityForks.get(source);
  requireValid(fork, 'Expected an engine-owned polity port.');
  return fork(hooks);
}

function makePort(initial             , initialPorts                       , politics          , hooks                  )             {
  let current = initial;
  let ports = initialPorts;
  const realmNames = initial.realms.map(realm => realm.name);
  const subscribers = new Set                                        ();
  let busy = false;

  const handle             = Object.freeze({
    snapshot: () => current,
    submit(input               )               {
      if (busy) return refused('A command is already in progress.');
      busy = true;
      const notes                     = [];
      let actor          = 1;
      let stage = 'Command';
      let attempted = current.turn;
      try {
        validatePolityCommand(input);
        const command = copy(input);
        const stagePorts = [...ports];
        const opened = new Set         ();
        let draft = current;
        const editable = (id         ) => {
          if (!opened.has(id)) {
            stagePorts[id - 1] = forkRegionPort(stagePorts[id - 1]);
            opened.add(id);
          }
          return stagePorts[id - 1];
        };
        const apply = (id         , step               , rival         )               => {
          const blocked = conflict(draft, id, step);
          let result              ;
          if (blocked) {
            result = refused(blocked);
          } else if (political(step)) {
            result = resolve(politics, draft, id, step);
          } else {
            const submitted = editable(id).submit(step);
            const claims = submitted.ok && (step.type === 'found'||step.type==='found-expedition')
              ? Object.freeze(draft.claims.filter(claim => claim.tile !== step.tile)) : draft.claims;
            result = submitted.ok ? {ok: true, state: Object.freeze({...draft, claims, realms: realmSnapshots(stagePorts, realmNames)})} :
              refused(submitted.reason);
          }
          if (result.ok) draft = result.state;
          else if (rival) notes.push({turn: attempted, realm: id, phase: blocked ? 'conflict' : 'proposal', reason: result.reason});
          return result;
        };

        if (command.type === 'advance') {
          attempted++;
          requireValid(integer(attempted), 'World turn exhausted.');
          const decisions                   = [];
          const seasonalWorkshops=new Map();
          const workshops=new Map                ();
          const workshopDecisions=new Map();
          const timberSpentOnRoad=new Set();
          for (const id of [2, 3]         ) {
            actor = id;
            stage = 'Rival planning';
            const proposals = hooks ? hooks.choose(draft, id, MAX_AI_ACTIONS) : politics.propose(draft, id, MAX_AI_ACTIONS);
            validateProposals(proposals);
            const queue = copy(proposals);
            const plan=hooks?.planWorkshop?.(draft,id,queue,MAX_AI_ACTIONS);
            if(plan){
              record(plan,['town','slot'],['seasonal']);
              requireValid(plan.seasonal===undefined||integer(plan.seasonal,1,10_000)&&plan.slot===queue.length,'Seasonal workshop needs an unused lawful action slot.');
              requireValid(integer(plan.town,1,10_000)&&integer(plan.slot,0,queue.length),'Invalid workshop slot.');
              const previous=queue[plan.slot];
              requireValid(previous?previous.motive==='productive-land'&&previous.command.type==='set-focus'&&previous.command.town===plan.town:
                queue.length<MAX_AI_ACTIONS,'Workshop cannot displace that action.');
              requireValid(!queue.some((p,i)=>i!==plan.slot&&'town' in p.command&&p.command.town===plan.town),'Workshop town already owns a command.');
              requireValid(!conflict(draft,id,{type:'set-focus',town:plan.town,focus:'craft'}),'Invalid workshop ownership.');
            }
            stage = 'Rival command';
            for (let slot=0;slot<=queue.length;slot++) {
              if(plan?.slot===slot){
                if(plan.seasonal)seasonalWorkshops.set(id,{town:plan.town,route:plan.seasonal});else workshops.set(id,plan.town);
                workshopDecisions.set(id,decisions.length);
                decisions.push({realm:id,turn:attempted,motive:'productive-land',accepted:true});
                continue;
              }
              const item=queue[slot];
              if(!item)break;
              const gate = hooks?.gate(draft, id, item.command);
              if (gate !== undefined) {
                requireValid(typeof gate === 'string' && gate.trim() && gate.length <= 1024, 'Invalid rival capability refusal.');
                notes.push({turn: attempted, realm: id, phase: 'proposal', reason: gate});
                decisions.push({realm: id, turn: attempted, motive: item.motive, accepted: false});
                continue;
              }
              const prior = draft;
              const result = apply(id, item.command, true);
              if (result.ok) {
                const c=item.command;
                if(c.type==='open-route'){
                  for(const town of [c.from,c.to]){
                    const before=prior.realms[id-1]?.state.base.towns.find(t=>t.id===town)?.stocks.timber;
                    const after=draft.realms[id-1]?.state.base.towns.find(t=>t.id===town)?.stocks.timber;
                    if(before!==undefined&&after!==undefined&&after<before)timberSpentOnRoad.add(id+':'+town);
                  }
                }
                if(c.type==='build-tool-housing')hooks?.paidIndustrialHousing?.(prior,draft,id,c.town);
                hooks?.accepted(prior, id, c, attempted);
              }
              decisions.push({realm: id, turn: attempted, motive: item.motive, accepted: result.ok});
            }
          }
          for (const id of REALM_IDS) {
            actor = id;
            stage = 'Regional advance';
            hooks?.beforeIndustrialClose?.(draft,id);
            const regional = editable(id);
            let workshop=workshops.get(id);
            const session=seasonalWorkshops.get(id), sessionTown=session?.town, regionalOpening=draft.realms[id-1].state;
            const seasonal=sessionTown===undefined?undefined:{town:sessionTown,seed:regionalOpening.base.world.seed,turn:regionalOpening.base.turn};
            if(seasonal)requireValid(id!==1&&regionalOpening.civic.priorities.includes('roads')&&regionalOpening.base.towns.some(t=>t.id===sessionTown&&t.focus==='food'),'Seasonal workshop lost its paid standing-food terms.');
            const meals=hooks?.protectedMeals?.(draft,id)??false;
            const shifts=hooks?.guildShifts?.(id)??false;
            const care=hooks?.clinicRecovery?.(draft,id)??false;
            const industrial=id!==1&&workshop!==undefined&&shifts?hooks?.industrialDelivery?.(draft,id,workshop,
              {meals,shifts,geographic:hooks.geographicMigration,care,weatherFrom:hooks.weatherFrom,headroom:hooks.workshopHeadroom}):undefined;
            const bridge=id!==1&&!industrial&&workshop!==undefined&&shifts?hooks?.replenishHouse?.(draft,id,
              {meals,shifts,geographic:hooks.geographicMigration,care,weatherFrom:hooks.weatherFrom,headroom:hooks.workshopHeadroom},workshop):undefined;
            const rivalPaired=Boolean(industrial||bridge)||id!==1&&workshop!==undefined&&shifts&&hooks?.preferPaired?.(draft,id,workshop,
               {meals,geographic:hooks.geographicMigration,care,weatherFrom:hooks.weatherFrom,headroom:hooks.workshopHeadroom});

            const harvest=id!==1&&!seasonal&&!rivalPaired&&shifts&&hooks?.preferHarvest?.(draft,id,
                {meals,shifts,geographic:hooks.geographicMigration,care,weatherFrom:hooks.weatherFrom,headroom:hooks.workshopHeadroom},workshop);
            const configureRegionalAdvance=()=>{
            if(meals||shifts||hooks?.geographicMigration||care||hooks?.weatherFrom!==undefined||hooks?.workshopHeadroom||id===1&&hooks?.pairedTown!==undefined)stagePorts[id-1]=forkRegionWithLaborPolicies(regional,hooks?.fiscalOpening?.[id],workshop,meals,shifts,hooks?.geographicMigration,care,id===1?hooks?.pairedTown:rivalPaired?workshop:undefined,hooks?.weatherFrom,hooks?.workshopHeadroom);
            else if(workshop!==undefined)stagePorts[id-1]=forkRegionWithWorkshop(regional,workshop,hooks?.fiscalOpening?.[id]);
            else if (hooks?.fiscalOpening) stagePorts[id - 1] = forkRegionWithFiscalOpening(regional, hooks.fiscalOpening[id]);
            };
            configureRegionalAdvance();
            const direct=id!==1&&!seasonal&&workshop===undefined&&!harvest&&shifts?hooks?.directMine?.(draft,id):undefined;
            const ore=direct??(id!==1&&!seasonal&&workshop===undefined&&!harvest&&shifts?hooks?.backhaul?.(draft,id,
              {meals,shifts,geographic:hooks.geographicMigration,care,weatherFrom:hooks.weatherFrom,headroom:hooks.workshopHeadroom}):undefined);
            // The opt-in food relay names a road of realm 1 only; other realms advance with an ordinary advance.
            const regionalCommand = industrial?{type:'advance',toolDispatch:industrial.route}:harvest?{type:'advance',harvestTown:harvest.town}:command.type === 'advance' && id !== 1 && (Object.hasOwn(command, 'relay')||Object.hasOwn(command,'toolDispatch')||Object.hasOwn(command,'harvestTown')) ? {type: 'advance'}                   : command;
            let result = withSeasonalCraft(seasonal,()=>withIndustrialOrder(industrial??bridge,()=>withSpareFreight(ore,()=>stagePorts[id - 1].submit(regionalCommand))));
            // Preserve the accepted road; drop only an optional workshop whose timber it spent.
            if(!result.ok&&workshop!==undefined&&timberSpentOnRoad.has(id+':'+workshop)&&
              result.reason===`Physics at turn ${attempted}: Workshop cannot protect reserves and produce a surplus.`){
              const index=workshopDecisions.get(id);
              decisions[index]={...decisions[index],accepted:false};
              notes.push({turn:attempted,realm:id,phase:'proposal',reason:'Workshop postponed after a road used its timber.'});
              workshop=undefined;
              stagePorts[id-1]=regional;
              configureRegionalAdvance();
              result=stagePorts[id-1].submit(regionalCommand);
            }
            if (!result.ok) throw new TypeError(result.reason);
            if(direct?.mined){
              requireValid(result.state.civic.report.funded.includes('roads')&&
                result.state.base.routes.some(r=>r.id===direct.road&&r.lastShipped===2)&&
                result.state.base.routes.some(r=>r.id===direct.backupRoad&&r.lastShipped>0),'Direct mine lacked paid physical deliveries.');
            }
            if(bridge)requireValid(result.state.civic.report.funded.includes('roads')&&result.state.base.routes.some(r=>r.id===bridge.road&&r.lastShipped===2),
              'Replenishment needs funded Roads and two actual tools.');
            if(ore?.posted){
              requireValid(result.state.civic.report.funded.includes('roads'),'Spare freight Roads were not actually funded.');
              hooks?.postedBackhaul?.(id,ore);
            }
            if(industrial){
              requireValid(validateIndustrialDelivery(draft.realms[id-1].state,result.state,industrial),'Industrial delivery lacked its cost, two arrivals, or funded Roads.');
              hooks?.usedIndustrialDelivery?.(id,attempted);
            }else if(rivalPaired)hooks?.usedPaired?.(id,attempted);
            if(harvest){
              requireValid(fieldUseSettled(result.state.base,harvest),'Field Tools result lacked its paid shipment.');
              hooks?.usedHarvest?.(id,attempted);
            }
          }
          stage = 'Diplomacy season';
          actor = 1;
          const claims = Object.freeze(draft.claims.filter(claim => attempted - claim.established < CLAIM_LIFETIME));
          const after = Object.freeze({...draft, turn: attempted, claims, realms: realmSnapshots(stagePorts, realmNames),
            decisions: copy(decisions)});
          const relations = politics.afterTurn(current, after);
          validateRelations(relations, attempted);
          validateTurnRelations(draft.relations, relations, attempted);
          draft = Object.freeze({...after, relations: ordered(relations)});
          if(hooks?.settleSeasonBatch){
            stage='External settlement batch';
            requireValid(!hooks.settleSeason,'Choose one settlement profile.');
            const transfers=hooks.settleSeasonBatch(draft);
            array(transfers,2);
            const used=new Set        ();
            for(const trade of transfers){
              record(trade,['from','to','good','units']);
              const {from,to,good,units}=trade;
              record(from,['realm','town']);record(to,['realm','town']);
              requireValid(REALM_IDS.some(id=>id===from.realm)&&REALM_IDS.some(id=>id===to.realm)&&
                from.realm!==to.realm&&integer(from.town,1)&&integer(to.town,1)&&
                STOCK.some(resource=>resource===good)&&integer(units,1),'Invalid batch transfer.');
              const sourceKey=from.realm+':'+from.town,targetKey=to.realm+':'+to.town;
              requireValid(!used.has(sourceKey)&&!used.has(targetKey),'Batch reused a town.');
              used.add(sourceKey);used.add(targetKey);
              stagePorts[from.realm-1]=forkRegionWithStockDelta(stagePorts[from.realm-1],{town:from.town,good,delta:-units});
              stagePorts[to.realm-1]=forkRegionWithStockDelta(stagePorts[to.realm-1],{town:to.town,good,delta:units});
            }
            if(transfers.length)draft=Object.freeze({...draft,realms:realmSnapshots(stagePorts,realmNames)});
          }
          if (hooks?.settleSeason) {
            stage = 'External settlement';
            const trade = hooks.settleSeason(draft);
            if (trade !== undefined) {
              record(trade, ['from', 'to', 'good', 'units'], ['afterPosting']);
              const {from, to, good, units, afterPosting} = trade;
              record(from, ['realm', 'town']);
              record(to, ['realm', 'town']);
              requireValid(REALM_IDS.some(id => id === from.realm) && REALM_IDS.some(id => id === to.realm) &&
                from.realm !== to.realm && integer(from.town, 1) && integer(to.town, 1) &&
                STOCK.some(resource => resource === good) && integer(units, 1), 'Invalid external transfer.');
              const source = forkRegionWithStockDelta(stagePorts[from.realm - 1], {town: from.town, good, delta: -units});
              const target = forkRegionWithStockDelta(stagePorts[to.realm - 1], {town: to.town, good, delta: units});
              stagePorts[from.realm - 1] = source;
              stagePorts[to.realm - 1] = target;
              draft = Object.freeze({...draft, realms: realmSnapshots(stagePorts, realmNames)});
              if (afterPosting !== undefined) {
                stage = 'Delivery trust';
                requireValid(typeof afterPosting === 'function', 'Invalid delivery-trust hook.');
                const a = Math.min(from.realm, to.realm);
                const b = Math.max(from.realm, to.realm);
                const pair = draft.relations.find(link => link.a === a && link.b === b);
                requireValid(pair && pair.stance === 'truce' && pair.until > attempted, 'Settlement trust requires an active truce.');
                const trust = afterPosting(draft);
                if (trust !== undefined) {
                  requireValid(integer(trust, 0, 6) && trust === pair.trust + 1, 'Invalid delivery-trust change.');
                  const relations = draft.relations.map(link => link === pair ? Object.freeze({...link, trust}) : link);
                  validateRelations(relations, attempted);
                  draft = Object.freeze({...draft, relations: Object.freeze(relations)});
                }
              }
            }
          }
        } else {
          stage = 'Player command';
          const result = apply(1, command, false);
          if (!result.ok) return result;
        }

        stage = 'World commit';
        validateShared(draft);
        ports = stagePorts;
        current = draft;
        latest.set(handle, freeze(notes));
        for (const subscriber of [...subscribers]) {
          try { subscriber(current); } catch { /* A committed snapshot is final. */ }
        }
        return Object.freeze({ok: true, state: current});
      } catch (error) {
        const detail = error instanceof Error ? error.message.slice(0, 1024) : 'Hook failed.';
        const reason = stage + ' at turn ' + attempted + ', realm ' + actor + ': ' + detail;
        notes.push({turn: attempted, realm: actor, phase: 'rollback', reason});
        return refused(reason);
      } finally {
        latest.set(handle, freeze(notes));
        busy = false;
      }
    },
    subscribe(observer                                        ) {
      subscribers.add(observer);
      return () => { subscribers.delete(observer); };
    },
  });
  // Submissions stage their own region forks before changing any realm.
  polityForks.set(handle, nextHooks => makePort(current, ports, politics, nextHooks));
  return handle;
}

function packed(fields   
                             
                             
                                
                                      
                                      
 )         {
  const payload = canonical({format: FORMAT, version: POLITY_VERSION, ruleset: POLITY_RULESET, ...fields});
  const bytes = utf8.encode(payload);
  const header = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.byteLength + header.length - 1 <= MAX_BYTES, 'Polity save exceeds the 6 MiB limit.');
  return header + payload.slice(1);
}

function encode(state             )         {
  record(state, ['version', 'ruleset', 'seed', 'turn', 'realms', 'claims', 'relations', 'decisions']);
  validateShared(state);
  const realms = state.realms.map(realm => {
    record(realm, ['id', 'name', 'state']);
    return {id: realm.id, name: realm.name, save: regionEngine.encode(realm.state)};
  });
  return packed({seed: state.seed, turn: state.turn, realms, claims: [...state.claims].sort((a, b) => a.tile - b.tile),
    relations: ordered(state.relations), decisions: state.decisions});
}

export const polityEngine               = Object.freeze({
  newGame(seed        , politics          )             {
    checkPolitics(politics);
    requireValid(integer(seed, 0, MAX_SEED), 'Expected a uint32 seed.');
    const ports = REALM_IDS.map(() => regionEngine.newGame(seed, regionRules));
    const relations = politics.initialRelations();
    validateRelations(relations, 0);
    const initial = Object.freeze({version: POLITY_VERSION, ruleset: POLITY_RULESET, seed: seed >>> 0, turn: 0,
      realms: realmSnapshots(ports, names), claims: Object.freeze([]), relations: ordered(relations), decisions: Object.freeze([])});
    validateShared(initial);
    return makePort(initial, ports, politics);
  },
  resume(bytes        , politics          )             {
    requireValid(typeof bytes === 'string' && bytes.length <= MAX_BYTES &&
      utf8.encode(bytes).byteLength <= MAX_BYTES, 'Polity save exceeds the 6 MiB limit.');
    const envelope = JSON.parse(bytes)           ;
    record(envelope, ['checksum', 'format', 'version', 'ruleset', 'seed', 'turn', 'realms', 'claims', 'relations', 'decisions']);
    requireValid(envelope.format === FORMAT && envelope.version === POLITY_VERSION && envelope.ruleset === POLITY_RULESET,
      'Unsupported polity save or ruleset.');
    requireValid(integer(envelope.seed, 0, MAX_SEED) && integer(envelope.turn), 'Invalid polity clock or seed.');
    array(envelope.realms, REALM_IDS.length);
    requireValid(envelope.realms.length === REALM_IDS.length, 'Expected exactly three realms.');
    const realmNames           = [];
    const ports = envelope.realms.map((realm, index) => {
      record(realm, ['id', 'name', 'save']);
      requireValid(realm.id === REALM_IDS[index] && typeof realm.name === 'string' &&
        realm.name.trim() && realm.name.length <= 40, 'Invalid realm identity.');
      realmNames.push(realm.name);
      requireValid(typeof realm.save === 'string', 'Expected exact regional save bytes.');
      return regionEngine.resume(realm.save, regionRules);
    });
    const decoded = {version: POLITY_VERSION, ruleset: POLITY_RULESET, seed: envelope.seed, turn: envelope.turn,
      realms: realmSnapshots(ports, realmNames), claims: envelope.claims, relations: envelope.relations,
      decisions: envelope.decisions}               ;
    validateShared(decoded);
    const initial = freeze(decoded);
    requireValid(encode(initial) === bytes, 'Polity save is noncanonical or its checksum does not match.');
    checkPolitics(politics);
    return makePort(initial, ports, politics);
  },
  encode,
});
