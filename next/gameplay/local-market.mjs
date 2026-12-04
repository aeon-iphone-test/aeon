// gameplay/local-market.mts: a bounded, reversible, integer local quote and a transport-adjusted lane score. Pure: integers in,
// integers out. No engine import, no mutation, no randomness, no clock. Indicative only: nothing here is money, a price that is
// paid, a balance, an auction, or a posted market. The same formula serves every realm (player and rivals alike).
//
// Model, in index points where 100 is neutral:
//   need(town)     = the amount the town wants to hold: food from its population, other goods from their industrial need
//   quote(town)    = clamp(floor(100 * (need + 1) / (stock + 1)), 25, 400): more shortage, higher quote, monotone
//   spread         = quote(destination) - quote(source): the value of supplying the destination over the source
//   friction       = min(FRICTION_CAP, FRICTION_PER_COST * cost), where cost is the actual terrain path cost (never a distance bonus)
//   net            = spread - friction: higher cost leaves less advantage
//   units          = min(source surplus over its reserve, destination shortage, route capacity)
//   value          = net * units when the lane is feasible, otherwise 0
// A lane is feasible only with an active treaty, an existing path, the same good, two realms, surplus, shortage, capacity, and
// a positive net. A forbidden lane cannot be promoted by any spread.
import {demandOf} from './depth.mjs';

export const LOCAL_GOODS = ['food', 'wood', 'ore', 'tools']         ;
                                                   

export const LM_BOUND = 10_000;          // every stock, reserve, need, cost, and capacity is an integer in [0, bound]
export const QUOTE_NEUTRAL = 100;
export const QUOTE_MIN = 25;
export const QUOTE_MAX = 400;
export const FRICTION_PER_COST = 2;     // index points of friction per unit of actual path cost (a documented model parameter)
export const FRICTION_CAP = 300;        // friction never exceeds this, so a very long path is refused rather than priced forever
export const INDUSTRY_NEED = 4;         // the non-food buffer the engine already uses (BUFFER_NEED); no recipe demand exists yet

                            
                         
                        
                           
                         
                                                                               
                                                                           
 

                             
                                                                     
                                                                                
                                                                    
 

                            
                             
                                  
                             
                                                                              
 

                                                                                                                           
                                                              

                            
                                                                                                                          
                             
                              
                               
                                    
                          
                            
                       
                         
                                                                                                              
                                                                                    
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// The demand the town wants to hold. Food follows its population (the engine's own food demand); every other good follows
// its industrial need. The two are never mixed, so food shortage and industrial shortage respond to different inputs.
export function needFor(good           , people        , season               , industrialNeed         = INDUSTRY_NEED)         {
  if (good === 'food') return demandOf(people, season);
  return industrialNeed;
}

export function quoteOf(stock        , need        )         {
  const raw = Math.floor((QUOTE_NEUTRAL * (need + 1)) / (stock + 1));
  return Math.min(QUOTE_MAX, Math.max(QUOTE_MIN, raw));
}

function validTown(t           )          {
  return isInt(t.realm, 0, 99) && isInt(t.town, 0, LM_BOUND) && (LOCAL_GOODS                     ).includes(t.good) &&
    isInt(t.stock, 0, LM_BOUND) && isInt(t.reserve, 0, LM_BOUND) && isInt(t.need, 0, LM_BOUND);
}

function validRoute(r            )          {
  return typeof r.exists === 'boolean' && isInt(r.cost, 0, LM_BOUND) && isInt(r.capacity, 0, LM_BOUND);
}

export function keyOf(source           , destination           )         {
  const g = LOCAL_GOODS.indexOf(source.good);
  return [source.realm, source.town, destination.realm, destination.town, g].join('.');
}

// The lane's score. Pure: the input is read, never changed.
export function scoreLane(input           )            {
  const {source, destination, route, treatyPermits} = input;
  const key = validTown(source) && validTown(destination) ? keyOf(source, destination) : 'invalid';
  const refuse = (reason            )            => Object.freeze({key, feasible: false, reason, sourceQuote: 0, destinationQuote: 0,
    spread: 0, friction: 0, net: 0, units: 0, value: 0, indicative: true         });
  if (!validTown(source) || !validTown(destination) || !validRoute(route) || typeof treatyPermits !== 'boolean') return refuse('invalid');
  if (source.realm === destination.realm) return refuse('same-realm');
  if (source.good !== destination.good) return refuse('mismatched-good');
  if (!treatyPermits) return refuse('forbidden-treaty');
  if (!route.exists) return refuse('no-path');

  const sourceQuote = quoteOf(source.stock, source.need + source.reserve);
  const destinationQuote = quoteOf(destination.stock, destination.need);
  const sellable = Math.max(0, source.stock - source.reserve);
  const shortage = Math.max(0, destination.need - destination.stock);
  const spread = destinationQuote - sourceQuote;
  const friction = Math.min(FRICTION_CAP, FRICTION_PER_COST * route.cost);
  const net = spread - friction;
  const units = Math.min(sellable, shortage, route.capacity);

  let reason             = 'feasible';
  if (sellable === 0) reason = 'no-surplus';
  else if (shortage === 0) reason = 'no-shortage';
  else if (route.capacity === 0) reason = 'no-capacity';
  else if (net <= 0) reason = 'net-not-positive';
  const feasible = reason === 'feasible';
  return Object.freeze({key, feasible, reason, sourceQuote, destinationQuote, spread, friction, net, units,
    value: feasible ? net * units : 0, indicative: true         });
}

// Ranks lanes by value, then by canonical key. Infeasible lanes are never first. Input order never changes the result.
export function rankLanes(inputs                      )                       {
  const scored = inputs.map(scoreLane);
  return Object.freeze([...scored].sort((a, b) => {
    if (a.value !== b.value) return b.value - a.value;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  }));
}
