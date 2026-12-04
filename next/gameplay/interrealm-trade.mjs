                                                         
// gameplay/interrealm-trade.mts: D7 independent economic diplomacy policy. Pure and isolated: integer inputs in, a delivery
// and an explanation out. No engine import, no I/O, no mutation of inputs, no prices, no persistence, no settlement.
// Research basis: bounded, meaningful trade over exact-quantity micromanagement (Victoria 3 diary #57, read as a design
// principle; no mechanics copied). The policy ranks one complementary partner and one good; it never moves stock itself.
//
// Delivery of one lane, with the truce as the gate:
//   delivered = truceActive ? min(surplus, deficit, room, routeCapacity, promised) : 0
//   surplus = max(0, sourceStock - sourceReserve)        the source keeps its reserve
//   deficit = max(0, destinationTarget - destinationStock) the destination takes only what it needs
//   room    = max(0, destinationCapacity - destinationStock) the destination cannot overflow
export const TRADE_GOODS = ['food', 'wood', 'ore', 'tools']         ;
                                                   

export const TRADE_BOUND = 10_000;        // every stock, reserve, target, capacity, and promise is an integer in [0, bound]
export const TRADE_MAX_DISTANCE = 8;      // a partner is nearby within this many tiles
export const tradeTileDistance=(a                              ,b                              )=>
  Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));

/** A first-town site comparison, not a trade quote. Rival development can change the answer. */
export function describeOpeningTradeRange(state            ,tileId       )             {
  const home=state.realms.find(r=>r.id===1)?.state.base;
  if(!home||home.towns.length)return null;
  const tile=home.world.tiles[tileId];
  if(!tile||tile.terrain==='water')return null;
  let min=Infinity;
  for(const realm of state.realms){
    if(realm.id===1)continue;
    for(const town of realm.state.base.towns){
      const target=home.world.tiles[town.tile];
      if(!target||town.adults+town.youth+town.elders===0)continue;
      min=Math.min(min,tradeTileDistance(tile,target));
    }
  }
  if(min===Infinity)return null;
  const loc='Nearest inhabited rival: '+min+(min===1?' tile':' tiles')+' away.';
  if(min<=TRADE_MAX_DISTANCE)return loc+' Within current trade range ('+TRADE_MAX_DISTANCE+'). A route, treaty and matching goods are still needed.';
  return loc+' Beyond current trade range ('+TRADE_MAX_DISTANCE+'). New settlements can change this.';
}
export const TRADE_MIN_TRUST = 2;         // bilateral trust (0 to 6) needed to be an eligible partner
export const TRUST_MAX = 6;
export const QUOTE_MIN = 25, QUOTE_MAX = 400;
export const QUOTE_NEUTRAL = 100; // a quote index is bounded the same way as the region quote

// Why a lane delivered what it did. `complete` means the promise was met. The others name the binding limit.
                                                                                                                                         
                                         

                                                                         

                            
                                                                               
                                                                                                              
                           
                               
                                                                                                             
                                    
                                                                             
                                                                               
                                                                                                      
                                                                              
                                                                             
                                                                     
                                                                         
                                                                                        
 

// What one lane actually delivers against what it promised, and why.
                           
                      
                            
                             
                               
 

                                             
                             
                                   
 

                          
                                                                                                         
                                           
 

function compareKey(a                   , b                   )         {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]  - b[i] ;
  return 0;
}

const GOOD_INDEX                                      = Object.freeze({food: 0, wood: 1, ore: 2, tools: 3});

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// The canonical key orders lanes: source realm, source town, destination realm, destination town, then good.
export function laneKey(lane                                         )         {
  return [lane.from.realm, lane.from.town, lane.to.realm, lane.to.town, GOOD_INDEX[lane.good]].join('.');
}

function validLane(lane           )          {
  if (!isInt(lane.from.realm, 0, 99) || !isInt(lane.from.town, 0, TRADE_BOUND)) return false;
  if (!isInt(lane.to.realm, 0, 99) || !isInt(lane.to.town, 0, TRADE_BOUND)) return false;
  if (lane.from.realm === lane.to.realm) return false;          // trade is between realms
  if (!TRADE_GOODS.includes(lane.good)) return false;
  for (const v of [lane.sourceStock, lane.sourceReserve, lane.destinationStock, lane.destinationTarget,
    lane.destinationCapacity, lane.routeCapacity, lane.promised]) {
    if (!isInt(v, 0, TRADE_BOUND)) return false;
  }
  if (!isInt(lane.destinationQuote, QUOTE_MIN, QUOTE_MAX)) return false;
  if (!isInt(lane.trust, 0, TRUST_MAX)) return false;
  if (!isInt(lane.distance, 0, TRADE_BOUND)) return false;
  return typeof lane.truceActive === 'boolean';
}

// One lane's delivery. Pure: the input is read, never changed.
export function deliveryOf(lane           )           {
  const id = laneKey(lane);
  if (!validLane(lane)) return {id, promised: 0, delivered: 0, reason: 'invalid'};
  const promised = lane.promised;
  if (promised === 0) return {id, promised, delivered: 0, reason: 'not-requested'};
  if (!lane.truceActive) return {id, promised, delivered: 0, reason: 'truce'};
  const surplus = Math.max(0, lane.sourceStock - lane.sourceReserve);
  const deficit = Math.max(0, lane.destinationTarget - lane.destinationStock);
  const room = Math.max(0, lane.destinationCapacity - lane.destinationStock);
  const route = lane.routeCapacity;
  const limit = Math.min(surplus, deficit, room, route);
  const delivered = Math.min(limit, promised);
  if (delivered === promised) return {id, promised, delivered, reason: 'complete'};
  // The binding limit names the reason. Ties go to the destination first (its target), then the reserve, room, route.
  if (deficit === limit) return {id, promised, delivered, reason: deficit === 0 ? 'no-deficit' : 'target'};
  if (surplus === limit) return {id, promised, delivered, reason: 'reserve'};
  if (room === limit) return {id, promised, delivered, reason: 'full'};
  return {id, promised, delivered, reason: 'capacity'};
}

function ineligibility(lane           )                         {
  if (lane.distance > TRADE_MAX_DISTANCE) return 'far';
  if (lane.trust < TRADE_MIN_TRUST) return 'trust';
  return undefined;
}

// Ranks the lanes and chooses one complementary nearby partner and one good. Order invariant: the input order never
// changes the result. Two lanes with the same canonical key are both refused as invalid, so no tie is left to input order.
export function rankTrade(lanes                      )          {
  const counts = new Map                ();
  for (const lane of lanes) counts.set(laneKey(lane), (counts.get(laneKey(lane)) ?? 0) + 1);
  const sorted = [...lanes].sort((a, b) => {
    const ka = laneKey(a), kb = laneKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  const explained              = sorted.map(lane => {
    const d = counts.get(laneKey(lane)) === 1
      ? deliveryOf(lane)
      : {id: laneKey(lane), promised: 0, delivered: 0, reason: 'invalid'         };
    const ineligible = validLane(lane) ? ineligibility(lane) : undefined;
    const eligible = ineligible === undefined && d.reason !== 'invalid';
    return Object.freeze({...d, eligible, ...(ineligible ? {ineligible} : {})})             ;
  });
  // Priority, most important first: a hungry destination's food; then the destination's scarcity (its quote above neutral);
  // then the delivered quantity; then the canonical key (already the order of `sorted`, so the first lane wins a full tie).
  let best                                                                   ;
  sorted.forEach((lane, index) => {
    const e = explained[index] ;
    if (!e.eligible || e.delivered === 0) return;
    const foodNeed = lane.good === 'food' && lane.destinationStock < lane.destinationTarget ? 1 : 0;
    const scarcity = Math.max(0, lane.destinationQuote - QUOTE_NEUTRAL);
    const key                           = [foodNeed, scarcity, e.delivered];
    if (!best || compareKey(key, best.key) > 0) best = {explained: e, key};
  });
  return Object.freeze({chosen: best?.explained, explained: Object.freeze(explained)})           ;
}
