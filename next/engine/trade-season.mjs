import {singleOreOrder} from './rival-ore-options.mjs';
import {rivalWorkshopRestockTarget} from '../gameplay/rival-workshop-transient.mjs';
                                                                      
                                                                  
                                                                         
import {demandOf, MAX_TOWNS, potentials, STORAGE_CAP} from '../gameplay/depth.mjs';
import {BUFFER_NEED, quoteIndex} from '../gameplay/region.mjs';
import {laneKey, rankTrade, TRADE_GOODS, TRADE_MAX_DISTANCE, TRADE_MIN_TRUST} from '../gameplay/interrealm-trade.mjs';
                                                                              
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';
import {depthGeography, saveChecksum} from './depth.mjs';
import {settleInterrealmTrade} from './interrealm-trade.mjs';
                                                                   
import {forkRivalEraPort, rivalEraEngine} from './rival-era.mjs';
                                                                             
                                                  
import {isTradePreference, rankTradeWithPreference, favorsFood, keepsTools} from './trade-preference.mjs';
                                                            
import {chooseExecutableOffer, evaluateMarketLane, industryNeeds, marketQuote, MAX_MARKET_INPUT, verifiedRoadPath} from './market-ranking.mjs';
                                                                           
import {integer, record, requireValid} from './validation.mjs';

export const TRADE_SEASON_VERSION = 10         ;
export const TRADE_SEASON_RULESET = 'aeon-interrealm-d7.1';
export const MAX_TRADE_SEASON_BYTES = 12 * 1024 * 1024;
export const MAX_SEASON_PATHS = 64;
const FORMAT = 'aeon-trade-season';
const utf8 = new TextEncoder();

                                                                        
                                           
                                                                          
                                                                  
                                                                                                 
   
                                                                                           
                                                                  
                                  
                               
                                                                                                                     
                                                                     
 

function canonical(value         )         {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

const goodKey = (good           )           => good === 'wood' ? 'timber' : good;
const people = (town      ) => town.youth + town.adults + town.elders;
const relation = (world             , a         , b         ) => world.relations.find(pair =>
  pair.a === Math.min(a, b) && pair.b === Math.max(a, b));

function endpoint(realm       , town      )           {
  return Object.freeze({realm: realm.id, town: town.id, label: realm.name + ' / ' + town.name});
}

/** Evaluate one committed season. Paths are derived from the authoritative map and never become saved links. */
export function planInterrealmDelivery(world             , preference                  = 'balanced',
    market                  )                                 {
  requireValid(isTradePreference(preference), 'Unknown trade preference.');
  requireValid(world.realms.length === 3 &&
    world.realms.every(realm => realm.state.base.towns.length <= MAX_TOWNS), 'Trade world exceeds candidate bounds.');
  const map = world.realms[0].state.base.world;
  const season = depthGeography.season(world.turn);
  const industry = market?.industry;
  const declarations = industry ? new Map                                        () : undefined;
  if (industry && declarations) {
    for (const realm of world.realms) {
      for (const town of realm.state.base.towns) {
        if (!people(town)) continue;
        declarations.set(town, industryNeeds(industry, realm.id, town, potentials(map, depthGeography, town.tile, season)));
      }
    }
  }
  const toolDemand=market?.projectToolDemand?.(world);
  // The opt-in construction order supplies one exact town, season and amount; absent it, this is undefined.
  const woodDemand=market?.constructionWoodDemand?.(world);
  const toolsFor=(realm        ,town       )=>{
    const target=toolDemand?.(realm,town)??0;
    requireValid(target===0||target===2,'Invalid project tools demand.');
    return target;
  };
  // Every rival may request at most one complete, stock-backed workshop restock.
  const rivalOrders=new Map                                     ();
  if(market?.autonomousWorkshopRestock){
    for(const realm of world.realms){
      if(realm.id===1)continue;
      const order=rivalWorkshopRestockTarget(realm.id,realm.state.base.towns.map(t=>({...t,realm:realm.id,town:t.id})),season);
      if(order)rivalOrders.set(realm.id,order);
    }
  }
  const oreTargets=new Map();
  if(market?.onlyIdleOre)for(const realm of world.realms){
   const id=singleOreOrder(realm,season,toolsFor);
   if(id!==null)oreTargets.set(realm.id,id);
  }
  const pairs = world.realms.flatMap(from => world.realms.flatMap(to => {
    const pact = relation(world, from.id, to.id);
    if (!trucePermitsDelivery(pact, world.turn) || !pact || pact.trust < TRADE_MIN_TRUST) return [];
    return from.state.base.towns.flatMap(source => to.state.base.towns.flatMap(destination => {
      const a = map.tiles[source.tile];
      const b = map.tiles[destination.tile];
      const distance = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      if (!people(source) || !people(destination) || distance > TRADE_MAX_DISTANCE) return [];
      const goods = TRADE_GOODS.flatMap(good => {
        if(market?.onlyIdleOre&&(good!=='ore'||oreTargets.get(to.id)!==destination.id))return [];
        if(good==='tools'&&from.id===1&&keepsTools(market?.preference))return [];
        const key = goodKey(good);
        const input = good === 'wood' || good === 'ore' ? good : undefined;
        const sourceIndustry = input ? declarations?.get(source)?.[input] ?? 0 : 0;
        let destinationIndustry = input ? declarations?.get(destination)?.[input] ?? 0 : 0;
        if(input==='wood'&&woodDemand)destinationIndustry=Math.max(destinationIndustry,woodDemand(to.id,destination.id));
        // In the opt-in profile, Materials can supply a staffed town before it switches into Craft.
        // Two timber is one small project cycle; no timber bid can exceed the real ore or staffed runs.
        if(input==='wood'&&market?.reserveWorkshopWood&&market.preference==='materials'&&to.id===1&&destination.focus!=='craft'){
          const workers=destination.adults+Math.floor(destination.youth/2);
          destinationIndustry=Math.max(destinationIndustry,Math.min(2,Math.floor(workers/2),destination.stocks.ore));
        }
        if(market?.onlyIdleOre&&input==='ore')destinationIndustry=1;
        const rivalOrder=rivalOrders.get(to.id);
        if(input==='wood'&&rivalOrder?.town===destination.id)destinationIndustry=Math.max(destinationIndustry,rivalOrder.target);
        const projectTools = good==='tools' && toolDemand!==undefined;
        const heldOre=market?.onlyIdleOre&&from.state.base.routes.some(r=>r.from===source.id&&r.load==='tools-order')?1:0;
        const sourceReserve = good === 'food' ? demandOf(people(source), season) : projectTools ? toolsFor(from.id,source.id) : Math.max(sourceIndustry,heldOre);
        const destinationTarget = good === 'food' ? demandOf(people(destination), season) :
          projectTools ? toolsFor(to.id,destination.id) : industry ? destinationIndustry : BUFFER_NEED;
        const sourceStock = source.stocks[key];
        const destinationStock = destination.stocks[key];
        if (sourceStock <= sourceReserve || destinationStock >= Math.min(destinationTarget, STORAGE_CAP)) return [];
        return [{good, sourceReserve, destinationTarget, sourceStock, destinationStock}];
      });
      return goods.length ? [{from, to, source, destination, distance, trust: pact.trust, goods}] : [];
    }));
  })).sort((a, b) => a.distance - b.distance || a.from.id - b.from.id || a.source.id - b.source.id ||
    a.to.id - b.to.id || a.destination.id - b.destination.id);

  const lanes = new Map                                                                                                                                     ();
  for (const candidate of pairs.slice(0, MAX_SEASON_PATHS)) {
    const {from, to, source, destination, distance, trust, goods} = candidate;
    const path = depthGeography.route(map, source.tile, destination.tile);
    if (!path) continue;
    const origin = endpoint(from, source);
    const target = endpoint(to, destination);
    for (const terms of goods) {
      const lane             = {...terms, from: {realm: origin.realm, town: origin.town},
        to: {realm: target.realm, town: target.town}, distance, trust, routeCapacity: path.capacity,
        promised: path.capacity, destinationCapacity: STORAGE_CAP,
        destinationQuote: quoteIndex(terms.destinationStock, terms.destinationTarget),
        truceActive: trucePermitsDelivery(relation(world, origin.realm, target.realm), world.turn)};
      lanes.set(laneKey(lane), {terms: lane, from: origin, to: target, path, sourcePopulation: people(source), destinationPopulation: people(destination)});
    }
  }
  const termsForRanking = [...lanes.values()].map(candidate => candidate.terms);
  const ranking = preference === 'balanced' || market ? rankTrade(termsForRanking) :
    rankTradeWithPreference(termsForRanking, preference);
  let chosen = ranking.chosen;
  let winningQuote                                            ;
  if (market) {
    chosen = undefined;
    const priority = market.preference;
    const executable = new Map                                                                     
                                                                                            ();
    let preferred                       ;
    let preferredQuote                                            ;
    // Explanations already use the canonical key order. Retain the first exact tie.
    for (const candidate of ranking.explained) {
      if (!candidate.eligible || candidate.delivered <= 0) continue;
      const {terms, path, from:source, to:target, sourcePopulation, destinationPopulation} = lanes.get(candidate.id) ;
      if(path.cost > MAX_MARKET_INPUT)continue;
      const choice=market.effectivePathCost?.(world,source,target,path)??path.cost;
      const pathCost=typeof choice==='number'?choice:choice.effectiveCost;
      const noOverlap=typeof choice!=='number'&&choice.baseCost===path.cost&&choice.effectiveCost===path.cost
        &&choice.sharedFundedRoadEdges===0&&Object.keys(choice).length===3;
      const roads=typeof choice==='number'||noOverlap?undefined:verifiedRoadPath(choice,pathCost,path.cost);
      requireValid(integer(pathCost,1,path.cost),'Invalid effective market path cost.');
      const {from, to, good, sourceStock, sourceReserve, destinationStock, destinationTarget, truceActive} = terms;
      const destinationNeed = market.model.needFor(good, destinationPopulation, season,
        industry ? destinationTarget : BUFFER_NEED);
      requireValid(destinationNeed === destinationTarget, 'Market need disagrees with physical demand.');
      const input                  = {
        source: {...from, good, stock: sourceStock, reserve: sourceReserve,
          need: good==='tools'&&toolDemand ? 0 : market.model.needFor(good, sourcePopulation, season, industry ? sourceReserve : BUFFER_NEED)},
        destination: {...to, good, stock: destinationStock, reserve: 0, need: destinationNeed},
        // Score only units already feasible under the physical ledger, including room and promise.
        route: {exists: true, cost: pathCost, capacity: candidate.delivered}, treatyPermits: truceActive,
      };
      const score = evaluateMarketLane(market.model, input);
      if (!score.feasible) continue;
      if (market.executableUnits) {
        const offer = {id: candidate.id, fromRealm: from.realm, toRealm: to.realm, good, physical: candidate.delivered,
          destinationQuote: score.destinationQuote, net: score.net};
        const units = market.executableUnits(Object.freeze(offer));
        const request=rivalOrders.get(to.realm);
        // An autonomous order must cover the whole incremental gap to a feasible job.
        if(good==='wood'&&request?.town===to.town&&units<request.target-destinationStock)continue;
        executable.set(offer.id, {offer: {...offer, units}, quote: marketQuote(world.turn + ':' + candidate.id, input, score, roads),
          candidate});
        continue;
      }
      const favorsPlayer = priority==='surplus-exports'?from.realm===1:to.realm===1&&
        ((favorsFood(priority) && good === 'food') || (priority === 'materials' && good !== 'food'));
      if (!winningQuote || score.value > winningQuote.indicativeValue) {
        chosen = candidate;
        winningQuote = marketQuote(world.turn + ':' + candidate.id, input, score, roads);
      }
      if (favorsPlayer && (!preferredQuote || score.value > preferredQuote.indicativeValue)) {
        preferred = candidate;
        preferredQuote = marketQuote(world.turn + ':' + candidate.id, input, score, roads);
      }
    }
    if (market.executableUnits) {
      const winner = chooseExecutableOffer([...executable.values()].map(row => row.offer), priority);
      // Only the unused regular settlement slot may carry the extra order. Reuse
      // the exact recorded demand, not a second transaction or rounded quote.
      if(!winner&&market.autonomousWorkshopRestock&&!market.onlyIdleOre&&world.realms.some(realm=>singleOreOrder(realm,season,toolsFor)!==null))
        return planInterrealmDelivery(world,preference,{...market,onlyIdleOre:true,
          projectToolDemand:()=>toolDemand,constructionWoodDemand:()=>woodDemand});
      if(market.observeExecutable){
        const eligible=[...executable.values()].filter(x=>x.offer.units>0).map(x=>{
          const lane=lanes.get(x.offer.id) ;
          return Object.freeze({id:x.offer.id,from:Object.freeze({realm:lane.from.realm,town:lane.from.town}),
            to:Object.freeze({realm:lane.to.realm,town:lane.to.town}),good:x.offer.good,executable:x.offer.units,
            quote:x.offer.destinationQuote,net:x.offer.net,sourceBefore:lane.terms.sourceStock,
            sourceReserve:lane.terms.sourceReserve,destinationBefore:lane.terms.destinationStock,
            destinationTarget:lane.terms.destinationTarget});
        });
        market.observeExecutable(Object.freeze({chosen:winner?.id??null,eligible:Object.freeze(eligible)}));
      }
      const selected = winner && executable.get(winner.id);
      chosen = selected?.candidate;
      winningQuote = selected?.quote;
    }
    if (chosen && preferred && preferredQuote) {
      const {from, to} = lanes.get(chosen.id) ;
      // Player intent does not displace a rival-only winner.
      if (from.realm === 1 || to.realm === 1) {
        chosen = preferred;
        winningQuote = preferredQuote;
      }
    }
  }
  if (!chosen) return;
  const {terms, from, to} = lanes.get(chosen.id) ;
  const {sourceStock, sourceReserve, destinationStock, destinationTarget, destinationCapacity, routeCapacity} = terms;
  const result = settleInterrealmTrade({sourceStock, sourceReserve, destinationStock, destinationTarget,
    destinationCapacity, routeCapacity, truceActive: trucePermitsDelivery(relation(world, from.realm, to.realm), world.turn)});
  requireValid(result.delivered > 0 && result.delivered === chosen.delivered && result.promised === chosen.promised,
    'Trade policy and settlement disagree.');
  if (market && winningQuote) market.onQuote(winningQuote);
  return Object.freeze({...result, id: world.turn + ':' + chosen.id, from, to, good: terms.good, turn: world.turn,
    reason: result.delivered === result.promised ? null : result.reason});
}

function validateEndpoint(value         )                            {
  record(value, ['realm', 'town', 'label']);
  requireValid((value.realm === 1 || value.realm === 2 || value.realm === 3) && integer(value.town, 1, 10_000) &&
    typeof value.label === 'string' && value.label.trim() && value.label.length <= 96, 'Invalid trade endpoint.');
}

function checkedReceipt(value         , latest        )                            {
  if (value === null) return null;
  record(value, ['id', 'from', 'to', 'good', 'turn', 'promised', 'delivered', 'reason',
    'sourceBefore', 'sourceAfter', 'destinationBefore', 'destinationAfter']);
  const {from, to, turn, promised, delivered, reason, sourceBefore, sourceAfter, destinationBefore, destinationAfter} = value;
  validateEndpoint(from);
  validateEndpoint(to);
  const good = TRADE_GOODS.find(item => item === value.good);
  requireValid(good && from.realm !== to.realm && integer(turn, 1, latest) && integer(promised, 1, 8) &&
    integer(delivered, 1, promised) && value.id === turn + ':' + laneKey({from, to, good}) &&
    integer(sourceBefore, 0, STORAGE_CAP) && integer(sourceAfter, 0, STORAGE_CAP) &&
    integer(destinationBefore, 0, STORAGE_CAP) && integer(destinationAfter, 0, STORAGE_CAP) &&
    sourceBefore - sourceAfter === delivered && destinationAfter - destinationBefore === delivered &&
    (delivered === promised ? reason === null :
      reason === 'reserve' || reason === 'full' || reason === 'no-deficit' || reason === 'capacity'),
    'Invalid actual trade receipt.');
  return Object.freeze({...value, from: Object.freeze({...from}), to: Object.freeze({...to})})                      ;
}

/** Rows accepted directly by the existing trade-evidence card. */
export function tradeReceipts(state                  ) {
  const receipt = state.lastTrade;
  if (!receipt) return Object.freeze([]);
  const {id, from, to, good, turn, promised, delivered, reason} = receipt;
  return Object.freeze([Object.freeze({id, from: from.label, to: to.label, good, turn, promised, delivered, reason})]);
}

function snapshot(rivalEra               , lastTrade                           )                   {
  return Object.freeze({version: TRADE_SEASON_VERSION, ruleset: TRADE_SEASON_RULESET, rivalEra, lastTrade});
}

                                                                                                               
const tradeForks = new WeakMap                                                                                                                    ();

export function forkTradeSeasonPort(source                 , hook                 ,
    preference                  = 'balanced', market                  )                  {
  const fork = tradeForks.get(source);
  requireValid(fork, 'Expected an engine-owned trade season port.');
  requireValid(isTradePreference(preference), 'Unknown trade preference.');
  return fork(hook, preference, market);
}

function port(initial              , last                           , credit                  ,
    preference                  = 'balanced', market                  )                  {
  let inner = initial;
  let current = snapshot(inner.snapshot(), last);
  let busy = false;
  const observers = new Set                                             ();
  const handle                  = Object.freeze({
    snapshot: () => current,
    submit(command            ) {
      if (busy) return Object.freeze({ok: false         , reason: 'A command is already in progress.'});
      busy = true;
      try {
        let receipt                                ;
        const candidate = forkRivalEraPort(inner, world => {
          const selected = planInterrealmDelivery(world, preference, market);
          if (!selected) return;
          receipt = selected;
          const {from, to, good, delivered} = selected;
          return {from: {realm: from.realm, town: from.town}, to: {realm: to.realm, town: to.town},
            good: goodKey(good), units: delivered,
            ...(credit ? {afterPosting: (posted             ) => credit(posted, selected)} : {})};
        });
        const result = candidate.submit(command);
        if (!result.ok) return result;
        const next = snapshot(result.state, receipt ?? current.lastTrade);
        inner = candidate;
        current = next;
        for (const observer of [...observers]) {
          try { observer(next); } catch { /* Publishing cannot roll back a committed season. */ }
        }
        return Object.freeze({ok: true         , state: next});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                             ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  tradeForks.set(handle, (hook, mode, selection) => port(inner, current.lastTrade, hook, mode, selection));
  return handle;
}

function pack(rivalEra        , lastTrade                           )         {
  const payload = canonical({format: FORMAT, version: TRADE_SEASON_VERSION, ruleset: TRADE_SEASON_RULESET, rivalEra, lastTrade});
  const bytes = utf8.encode(payload);
  const prefix = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.length + prefix.length - 1 <= MAX_TRADE_SEASON_BYTES, 'Trade save exceeds 12 MiB.');
  return prefix + payload.slice(1);
}

export const tradeSeasonEngine = Object.freeze({
  newGame(seed        , progression             , rivals            )                  {
    return port(rivalEraEngine.newGame(seed, progression, rivals), null);
  },
  upgrade(v9        , progression             , rivals            )                  {
    return port(rivalEraEngine.resume(v9, progression, rivals), null);
  },
  encode(state                  )         {
    record(state, ['version', 'ruleset', 'rivalEra', 'lastTrade']);
    requireValid(state.version === TRADE_SEASON_VERSION && state.ruleset === TRADE_SEASON_RULESET, 'Unsupported trade state.');
    return pack(rivalEraEngine.encode(state.rivalEra), checkedReceipt(state.lastTrade, state.rivalEra.era.world.turn));
  },
  resume(bytes        , progression             , rivals            )                  {
    requireValid(typeof bytes === 'string' && bytes.length <= MAX_TRADE_SEASON_BYTES &&
      utf8.encode(bytes).length <= MAX_TRADE_SEASON_BYTES, 'Trade save exceeds 12 MiB.');
    const envelope = JSON.parse(bytes)           ;
    record(envelope, ['checksum', 'format', 'version', 'ruleset', 'rivalEra', 'lastTrade']);
    requireValid(envelope.format === FORMAT && envelope.version === TRADE_SEASON_VERSION &&
      envelope.ruleset === TRADE_SEASON_RULESET && typeof envelope.rivalEra === 'string', 'Unsupported trade save or ruleset.');
    const inner = rivalEraEngine.resume(envelope.rivalEra, progression, rivals);
    const receipt = checkedReceipt(envelope.lastTrade, inner.snapshot().era.world.turn);
    requireValid(pack(envelope.rivalEra, receipt) === bytes, 'Trade save is noncanonical or checksum does not match.');
    return port(inner, receipt);
  },
});
