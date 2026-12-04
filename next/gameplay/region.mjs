// D2 regional institutions: a pure integer layer over the verified V5 physical state.
// It never changes V5 stocks, cohorts or routes. Receipts come from the season's actual produced goods and actual
// shipped units. Quotes are end-of-season readings (stock against a local need), not market prices. Services change
// civic stability only; their relief is always zero, because nothing in V5 creates or moves stock for them.
// Pure and deterministic: no Date, no randomness, no I/O, no engine import.
import {STOCK,TOOL_HOUSING,ZERO_STOCK} from '../depth-contracts.mjs';
                                                                                                       
import {REGION_RULESET, REGION_VERSION} from '../region-contracts.mjs';
             
               
             
          
                
                 
              
               
               
              
              
              
          
                                 
import {demandOf, depthRules, foodReserveTarget, materialWorkshopTarget, STORAGE_CAP} from './depth.mjs';

// ---- Model constants (integers). Each is a documented model choice, not a claim about any real economy. ----
export const TAX_PERCENT                                    = Object.freeze({low: 10, standard: 20, high: 35});
export const TAX_STABILITY                                    = Object.freeze({low: 1, standard: 0, high: -2});
export const PROGRAM_COST                                    = Object.freeze({granary: 3, roads: 2, clinic: 3});
export const PROGRAMS                     = Object.freeze(['granary', 'roads', 'clinic']);
export const TAXES                     = Object.freeze(['low', 'standard', 'high']);
export const START_TREASURY = 4;
export const START_STABILITY = 50;
export const MAX_SLOTS = 3;
export const PEOPLE_PER_SLOT = 10;
export const QUOTE_MIN = 25;
export const QUOTE_MAX = 400;
export const QUOTE_NEUTRAL = 100;
export const BUFFER_NEED = 4;            // need, in units, for goods other than food
export const DISTRESS_HEALTH = 50;       // a town below this health is in distress
export const HUNGER_PENALTY = 3;         // per hungry town, without a granary
export const HUNGER_PENALTY_GRANARY = 1; // per hungry town, with a granary funded
export const HIGH_TAX_HUNGER_PENALTY = 2;// extra per hungry town under the high band (food stress)
export const CROWDING_PENALTY = 1;
export const ISOLATION_PENALTY = 1;      // per isolated town, unless roads are funded
export const ROUTE_SUPPORT_CAP = 2;      // roads: at most this much support per season
export const CLINIC_OFFSET_CAP = 2;      // clinic: at most this much offset per season
export const STABILITY_RECOVERY = 1;     // a season with no hungry town

const clamp = (n        , lo        , hi        ) => Math.min(hi, Math.max(lo, n));
const peopleOf = (t                                                 ) => t.youth + t.adults + t.elders;
const refuse = (reason        )                   => ({reason});

// Administrative slots this season: one, plus one per ten people, up to three.
export function adminSlots(people        )         {
  return clamp(1 + Math.floor(people / PEOPLE_PER_SLOT), 1, MAX_SLOTS);
}

// Quote for one town and good: integer, bounded, neutral at 100 when stock matches the local need.
export function quoteIndex(stock        , need        )         {
  return clamp(Math.floor((100 * (need + 1)) / (stock + 1)), QUOTE_MIN, QUOTE_MAX);
}

// Local reserve: food keeps next season's demand; other goods keep nothing.
function reserveOf(town      , good          , next                                 )         {
  return good === 'food' ? demandOf(peopleOf(town), next) : 0;
}

function quotesOf(state            , next                                 )                {
  const out                = [];
  for (const t of state.towns) {
    for (const k of STOCK) {
      const stock = t.stocks[k];
      const reserve = reserveOf(t, k, next);
      const need = k === 'food' ? reserve : BUFFER_NEED;
      out.push(Object.freeze({town: t.id, good: k, stock, reserve, index: quoteIndex(stock, need)}));
    }
  }
  return out;
}

// Per-route flow of the season that just ran. `units` is the authoritative shipped amount (V5 lastShipped).
// A zero reason is given only when the current reading supports it; otherwise it is 'idle'.
function deliveriesOf(state            , next                                 ,geo          )                   {
  return state.routes.map(r => {
    const origin = state.towns.find(t => t.id === r.from);
    const dest = state.towns.find(t => t.id === r.to);
    const units = r.lastShipped;
    let signal              = 'idle';
    if (units > 0) signal = 'flowing';
    else if (origin && dest) {
      if(r.load==='reserve'&&dest.stocks.food>=reserveOf(dest,'food',next)) signal='destination-reserve';
      else if(r.load==='food-buffer'&&dest.stocks.food>=foodReserveTarget(peopleOf(dest),next,geo.season(state.turn+1))) signal='destination-reserve';
      else if (r.good === 'food' && origin.stocks.food <= reserveOf(origin, 'food', next)) signal = 'source-reserve';
      else if(r.load==='workshop-stock'&&dest.stocks.timber>=materialWorkshopTarget(dest)) signal='destination-reserve';
      else if(r.load==='workshop-stock'&&origin.stocks.timber<=TOOL_HOUSING.timber) signal='source-reserve';
      else if(r.load==='tools-buffer'&&dest.stocks.tools>=TOOL_HOUSING.tools) signal='destination-reserve';
      else if((r.load==='tools-surplus'||r.load==='tools-buffer')&&origin.stocks.tools<=TOOL_HOUSING.tools) signal='source-reserve';
      else if (dest.stocks[r.good] >= STORAGE_CAP) signal = 'destination-full';
    }
    return Object.freeze({route: r.id, units, capacity: r.capacity, signal});
  });
}

// Stability terms for one season, reported separately so each consequence is visible and testable.
                                 
                                                                                                      
                                                                                                      
 

export function stabilityTerms(state            , funded                    , tax         )                 {
  const granary = funded.includes('granary');
  const roads = funded.includes('roads');
  const clinic = funded.includes('clinic');
  const hungry = state.towns.filter(t => t.warnings.includes('hunger')).length;
  const crowded = state.towns.filter(t => t.warnings.includes('crowding')).length;
  const isolated = state.towns.filter(t => t.warnings.includes('isolated')).length;
  const flowing = state.routes.filter(r => r.lastShipped > 0).length;
  const distressed = state.towns.filter(t => t.health < DISTRESS_HEALTH).length;
  const recovery = hungry === 0 ? STABILITY_RECOVERY : 0;
  const taxTerm = TAX_STABILITY[tax] - (tax === 'high' ? HIGH_TAX_HUNGER_PENALTY * hungry : 0);
  const hungerTerm = -hungry * (granary ? HUNGER_PENALTY_GRANARY : HUNGER_PENALTY);
  const crowdingTerm = -crowded * CROWDING_PENALTY;
  const isolationTerm = roads ? 0 : -isolated * ISOLATION_PENALTY;
  const roadsTerm = roads ? clamp(flowing, 0, ROUTE_SUPPORT_CAP) : 0;
  const clinicTerm = clinic ? clamp(distressed, 0, CLINIC_OFFSET_CAP) : 0;
  const total = recovery + taxTerm + hungerTerm + crowdingTerm + isolationTerm + roadsTerm + clinicTerm;
  return Object.freeze({recovery, tax: taxTerm, hunger: hungerTerm, crowding: crowdingTerm, isolation: isolationTerm,
    roads: roadsTerm, clinic: clinicTerm, total});
}

export const ZERO_RELIEF        = Object.freeze({...ZERO_STOCK});

// The season hook: one authoritative turn. It refuses (returns the reason) when before and after are not consecutive
// turns of the same world, or when no geography is supplied to fix the winter reserve. A refused hook changes nothing.
export function seasonChecked(
  before            , after            , civic            , geo            ,
)                                                              {
  if (!geo) return {ok: false, reason: 'geography is required for the seasonal reserve'};
  if (after.turn !== before.turn + 1) return {ok: false, reason: 'the hook is not for the next turn'};
  if (after.world.seed !== before.world.seed || after.world.width !== before.world.width || after.world.height !== before.world.height) {
    return {ok: false, reason: 'the hook is for another world'};
  }
  const next = geo.season(after.turn);
  const people = after.towns.reduce((n, t) => n + peopleOf(t), 0);
  const slots = adminSlots(people);

  // Receipts: actual produced goods plus actual shipped units this season, taxed at the chosen band.
  const producedUnits = STOCK.reduce((n, k) => n + after.ledger.produced[k], 0);
  const shippedUnits = after.routes.reduce((n, r) => n + r.lastShipped, 0);
  const base = producedUnits + shippedUnits;
  const receipts = Math.floor((base * TAX_PERCENT[civic.tax]) / 100);

  // Funding: priorities in order, at most one program per administrative slot, and only from money on hand.
  const pool = civic.treasury + receipts;
  const funded            = [];
  const deferred            = [];
  let spent = 0;
  for (const p of civic.priorities) {
    const cost = PROGRAM_COST[p];
    if (funded.length < slots && spent + cost <= pool) {
      funded.push(p);
      spent += cost;
    } else deferred.push(p);
  }
  const treasury = pool - spent;

  const terms = stabilityTerms(after, funded, civic.tax);
  const stability = clamp(civic.stability + terms.total, 0, 100);
  const deliveries = deliveriesOf(after, next,geo);
  const report               = Object.freeze({
    receipts, spent, administration: slots,
    relief: ZERO_RELIEF,
    funded: Object.freeze(funded), deferred: Object.freeze(deferred),
    quotes: Object.freeze(quotesOf(after, next)),
    deliveries: Object.freeze(deliveries),
  });
  return {ok: true, civic: Object.freeze({
    tax: civic.tax, treasury, stability, priorities: civic.priorities, report,
  })              };
}

// Civic commands. Refusals leave the civic state unchanged.
export function revise(civic            , command              )                                {
  if (command.type === 'set-tax') {
    if (!TAXES.includes(command.band)) return refuse('Unknown tax band.');
    if (command.band === civic.tax) return refuse('That tax band is already set.');
    return Object.freeze({...civic, tax: command.band});
  }
  if (command.type === 'set-programs') {
    const list = command.priorities;
    if (list.length > MAX_SLOTS) return refuse(`At most ${MAX_SLOTS} programs can be listed.`);
    if (new Set(list).size !== list.length) return refuse('Each program can be listed once.');
    if (list.some(p => !PROGRAMS.includes(p))) return refuse('Unknown program.');
    return Object.freeze({...civic, priorities: Object.freeze([...list])});
  }
  return refuse('Unknown civic command.');
}

export const regionRules              = Object.freeze({
  initial(base            )             {
    void base;
    return Object.freeze({
      tax: 'standard', treasury: START_TREASURY, stability: START_STABILITY, priorities: Object.freeze([]             ),
      report: Object.freeze({
        receipts: 0, spent: 0, administration: 0, relief: ZERO_RELIEF, funded: Object.freeze([]), deferred: Object.freeze([]),
        quotes: Object.freeze([]), deliveries: Object.freeze([]),
      }),
    });
  },
  revise(civic            , command              ) {
    return revise(civic, command);
  },
  season(before            , after            , civic            , geo            )             {
    const r = seasonChecked(before, after, civic, geo);
    if (!r.ok) throw new Error(r.reason);
    return r.civic;
  },
});

// Composition for one command, atomic: a V5 command or a civic command either publishes both layers or nothing.
// An advance whose civic hook refuses publishes nothing. The engine lane should mirror this order.
export function regionStep(state             , command               , geo           )               {
  if (command.type === 'set-tax' || command.type === 'set-programs') {
    const next = revise(state.civic, command);
    if ('reason' in next) return {ok: false, reason: next.reason};
    return {ok: true, state: Object.freeze({...state, civic: next})};
  }
  const v5 = depthRules.step(state.base, command                , geo);
  if (!v5.ok) return {ok: false, reason: v5.reason};
  if (command.type !== 'advance') {
    return {ok: true, state: Object.freeze({...state, base: v5.state})};
  }
  const civic = seasonChecked(state.base, v5.state, state.civic, geo);
  if (!civic.ok) return {ok: false, reason: civic.reason};
  return {ok: true, state: Object.freeze({...state, base: v5.state, civic: civic.civic})};
}

export function newRegion(base            )              {
  return Object.freeze({version: REGION_VERSION, ruleset: REGION_RULESET, base, civic: regionRules.initial(base)});
}
