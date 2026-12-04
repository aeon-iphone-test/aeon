// gameplay/trade-preference-guidance.mts: concise guidance for a trade preference, from observed records. Pure: no engine import,
// no mutation, no randomness, no clock. It reads the same per-season CampaignRecord[] as the projection, changes no threshold,
// and makes no selection decision (the trade selection algorithm is not this module's).
//
// One bounded priority per preference, in the spirit of the Victoria micromanagement lesson: the player sets an intent (a
// priority), not per-unit quantities. Every statement is tagged DEMONSTRATED (read from committed receipts and records) or
// ANTICIPATED (a future effect the priority is expected to have). Anticipated effects are never counted as observed.
                                                         
import {REAL_SHIPMENT_SEASONS, REAL_IMPORT_UNITS, DEFAULT_RULES, CAMPAIGN_HORIZON} from './trade-campaign.mjs';

export const PREFERENCES = ['balanced', 'food-security', 'materials']         ;
                                                    

export const PRIORITIES = ['restore-food', 'open-treaty', 'hold-treaty', 'create-import-need', 'none']         ;
                                                 

                                                                                                     

// Why no trade is eligible. Only facts visible in the records are named; a cause the records cannot show is not guessed.
                                                                                        

                                   
                                                                               
                                                                                                 
 
                                    
                                                                                
                                                                            
                                                                                                      
 

                           
                                  
                                  
                              
                                                                        
                                                
                                                     
                                                     
 

                   
                           
                             
                              
                                                                                               
                                                                                          
                                                                         
                                                                        
                                                                          
                                                                                                               
                                             
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

function valid(r                )          {
  const flow = (f                                  ) => ['food', 'ore', 'timber', 'tools'].every(g => isInt(f[g], 0, 10_000));
  return isInt(r.season, 0, 10_000) && isInt(r.shipmentUnits, 0, 10_000) && typeof r.shipmentUnderTruce === 'boolean' &&
    typeof r.truceActive === 'boolean' && isInt(r.playerFood, 0, 100_000) && isInt(r.hungryTowns, 0, 1_000) &&
    flow(r.inbound) && flow(r.outbound);
}

// The observed summary. Net imports follow the same rule as the real objective: per good, inbound minus outbound, under truce.
function summarize(records                           )          {
  const ordered = [...records].sort((a, b) => a.season - b.season);
  const seasons = new Set        ();
  const inbound = {food: 0, ore: 0, timber: 0, tools: 0};
  const outbound = {food: 0, ore: 0, timber: 0, tools: 0};
  let peak = 0, streak = 0, lastShipment                = null;
  for (const r of ordered) {
    if (r.shipmentUnits > 0 && r.shipmentUnderTruce) { seasons.add(r.season); lastShipment = r.season; }
    if (r.shipmentUnderTruce) for (const g of ['food', 'ore', 'timber', 'tools']         ) {
      inbound[g] += r.inbound[g];
      outbound[g] += r.outbound[g];
    }
    streak = r.hungryTowns > 0 ? streak + 1 : 0;
    peak = Math.max(peak, streak);
  }
  const last = ordered[ordered.length - 1] ;
  const streakNow = streak;
  const netImports = (['food', 'ore', 'timber', 'tools']         ).reduce((a, g) => a + Math.max(0, inbound[g] - outbound[g]), 0);
  return Object.freeze({
    seasons: ordered.length, truceNow: last.truceActive, truceEver: ordered.some(r => r.truceActive),
    shipmentSeasons: seasons.size, netImports, food: last.playerFood, hungryNow: last.hungryTowns,
    peakHungry: peak, lastShipmentSeason: lastShipment, streakNow,
  });
}

const FLOOR = DEFAULT_RULES.foodFloor;

// The one priority for a preference, from the summary. Fixed rules; no thresholds are changed here.
function choose(preference            , s         )                                                                           {
  // Starving means what the objective calls collapse or shortage: food below the floor, or a hungry run still going at the end.
  // A single hungry season with food at the floor is not starvation, and the objective does not treat it as one.
  const starving = s.food < FLOOR || s.streakNow >= DEFAULT_RULES.collapseStreak;
  const noTruce = !s.truceNow;
  if (s.seasons === 0) return {priority: 'none', status: 'invalid', cause: null};
  if (s.shipmentSeasons >= REAL_SHIPMENT_SEASONS && s.netImports >= REAL_IMPORT_UNITS && !starving) {
    return {priority: 'hold-treaty', status: 'complete', cause: null};
  }
  // Every preference feeds a starving realm first: no other priority can be met while people go hungry.
  if (starving) return {priority: 'restore-food', status: 'attention', cause: null};
  if (noTruce) return {priority: 'open-treaty', status: 'no-eligible-trade', cause: 'no-truce'};
  if (s.shipmentSeasons === 0) return {priority: 'hold-treaty', status: 'no-eligible-trade', cause: 'no-shipment-under-truce'};
  if (preference === 'food-security') return {priority: 'hold-treaty', status: 'on-track', cause: null};
  // Balanced and materials both want imports; a lane can only deliver into a deficit, so the need is created on purpose.
  if (s.netImports < REAL_IMPORT_UNITS) {
    return {priority: 'create-import-need', status: 'no-eligible-trade', cause: 'no-import-deficit'};
  }
  return {priority: 'hold-treaty', status: 'on-track', cause: null};
}

const HEADLINE                                     = Object.freeze({
  'restore-food': 'Return the hungry towns to food first; a starving town cannot supply other goods.',
  'open-treaty': 'Offer a truce to a neighbour within eight tiles; no trade can move without one.',
  'hold-treaty': 'Keep the treaty open and the towns fed; shipments need an active truce.',
  'create-import-need': 'Put one town on materials, so the treaty has a deficit to fill.',
  'none': 'Record a season before choosing a priority.',
});

const ANTICIPATED                                                           = Object.freeze({
  'restore-food': [{effect: 'The hungry-town count reaches zero within two seasons.', measure: 'hungryTowns == 0 for two consecutive recorded seasons', claimed: false}],
  'open-treaty': [{effect: 'A truce is in force at the next recorded season.', measure: 'truceActive true at the next season', claimed: false}],
  'hold-treaty': [{effect: 'A committed shipment under truce appears in a later season.', measure: 'a new shipmentUnderTruce season', claimed: false}],
  'create-import-need': [{effect: 'A committed import of at least one unit appears in a later season.', measure: 'inbound units > 0 under truce', claimed: false}],
  'none': [],
});

// The guidance for one preference, from observed records. Invalid or empty input is reported, never guessed.
export function guidanceFor(records                           , preference            )           {
  if (!PREFERENCES.includes(preference)) throw new Error('unknown preference');
  if (!Array.isArray(records) || records.length === 0 || records.length > CAMPAIGN_HORIZON + 1 || !records.every(valid)) {
    return Object.freeze({preference, status: 'invalid'         , priority: 'none'         ,
      headline: HEADLINE.none, noEligibleTrade: null,
      demonstrated: Object.freeze([{fact: 'No valid season was recorded.', season: null}]), anticipated: Object.freeze([])});
  }
  const s = summarize(records);
  const {priority, status, cause} = choose(preference, s);
  const demonstrated                     = [
    {fact: `${s.shipmentSeasons} shipment seasons under truce, observed in committed receipts.`, season: null},
    {fact: `${s.netImports} net imported units, observed in committed receipts.`, season: null},
    {fact: `Food ${s.food} at the last recorded season; ${s.hungryNow} hungry town(s); a hungry run of ${s.streakNow} season(s) still going.`, season: s.seasons - 1},
  ];
  if (s.lastShipmentSeason !== null) demonstrated.push({fact: 'The last committed shipment under truce.', season: s.lastShipmentSeason});
  if (cause === 'no-truce') demonstrated.push({fact: 'No truce is in force at the last recorded season.', season: s.seasons - 1});
  if (cause === 'no-shipment-under-truce') demonstrated.push({fact: 'A truce was in force, but no shipment under it was committed.', season: null});
  if (cause === 'no-import-deficit') demonstrated.push({fact: 'Shipments are exports only: no import was committed, so no need was filled.', season: null});
  return Object.freeze({
    preference, status, priority, headline: HEADLINE[priority], noEligibleTrade: cause,
    demonstrated: Object.freeze(demonstrated), anticipated: Object.freeze(ANTICIPATED[priority]),
  });
}
