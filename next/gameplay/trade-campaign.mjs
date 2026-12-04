// gameplay/trade-campaign.mts: an authored, bounded strategic trade campaign objective. Pure: a campaign record in, a
// status and an explanation out. No engine import, no Date, no Math.random, no I/O, no mutation of inputs.
//
// The objective is an accomplishment, not a promise. A season counts as trade only when a committed shipment moved goods
// under an active truce. The reducer reads per-season records of what actually happened. Promises, expired truces, and
// empty seasons cannot produce a win. The reducer is injected: the runner passes its rules, and tests can pass others.
//
// Research basis: the Old World developer postmortem (part 2) warns that a single best path makes play rote, so the campaign
// offers two openings that trade off domestic safety against treaty use. Victoria 3 precedent: trade meaningful over
// exact-quantity micromanagement, so the player commits to one opening and one treaty, not per-unit orders. No code copied.

export const CAMPAIGN_HORIZON = 12;      // seasons, the whole challenge
export const SHIPMENT_SEASONS_NEEDED = 3; // distinct seasons with a real shipment under truce
export const IMPORT_UNITS_NEEDED = 6;    // imported units delivered across the campaign
export const FOOD_FLOOR = 6;             // domestic food the player must hold at the end
export const COLLAPSE_STREAK = 3;        // consecutive hungry seasons that count as collapse

                                                                        
export const OPENINGS                     = Object.freeze(['reserve-first', 'treaty-first', 'mixed-treaty']             );
                                                       
export const CAMPAIGN_GOODS                  = Object.freeze(['food', 'ore', 'timber', 'tools']          );

// The domestic lever each opening uses, and whether it seeks the treaty as soon as the rules allow.
                              
                            
                                                                                                                 
                                                                                                                                                  
                                
 
// reserve-first: settle a second town and keep every town on food, so the domestic reserve carries the realm; trade only
// the deficits that remain. treaty-first: hold one town on materials and import the food it lacks through the treaty.
// mixed-treaty: settle a second town, keep the first on food for the domestic reserve, put the second on materials to
// export ore the partner lacks, and import the food the domestic town cannot cover.
export const OPENING_PLANS                                         = Object.freeze({
  'reserve-first': {opening: 'reserve-first', towns: 2, focus: 'food', seeksTreaty: true},
  'treaty-first': {opening: 'treaty-first', towns: 1, focus: 'materials', seeksTreaty: true},
  'mixed-treaty': {opening: 'mixed-treaty', towns: 2, focus: 'mixed', seeksTreaty: true},
});

// What the campaign measures, season by season. Every field comes from committed state or a committed receipt.
                                 
                          
                                                                                                                           
                                                                                         
                                                                                                                       
                                                                                                                    
                                                                                           
                                                                                        
                                                                                      
                                                                                             
                                                                                       
 

                                
                           
                                         
                                     
                             
                                  
 
export const DEFAULT_RULES                = Object.freeze({
  horizon: CAMPAIGN_HORIZON, shipmentSeasonsNeeded: SHIPMENT_SEASONS_NEEDED, importUnitsNeeded: IMPORT_UNITS_NEEDED,
  foodFloor: FOOD_FLOOR, collapseStreak: COLLAPSE_STREAK,
});

                                                        
const none = ()                       => ({food: 0, ore: 0, timber: 0, tools: 0});
                            
                                                                                               
                                                                                                     
                                                                 
                                                                                                    
                                                                                                           
                                                                                                   
                                                                 
                            // fail closed

                                  
                                  
                                  
                                                                                                                 
                                                                                                                            
                                                                                                                       
                                                                               
                                                                                       
                             
                               
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

function validFlow(f                                )          {
  return CAMPAIGN_GOODS.every(g => isInt(f[g], 0, 10_000));
}

function validRecord(r                )          {
  return isInt(r.season, 0, 10_000) && isInt(r.shipmentUnits, 0, 10_000) && typeof r.shipmentUnderTruce === 'boolean' &&
    validFlow(r.inbound) && validFlow(r.outbound) &&
    isInt(r.importedTotal, 0, 100_000) && isInt(r.allowanceLeft, 0, 100_000) && isInt(r.playerFood, 0, 100_000) &&
    isInt(r.hungryTowns, 0, 1_000) && typeof r.truceActive === 'boolean';
}

// Reduces the campaign records to an outcome. Pure and order invariant over the seasons (they are sorted first).
// A shipment counts only under truce and only once per season; a season with no shipment never counts.
export function reduceCampaign(records                           , rules                = DEFAULT_RULES)                  {
  const fail = (explanation        )                  => Object.freeze({
    status: 'lost', reason: 'invalid', shipmentSeasons: 0, importedUnits: 0, exportedUnits: 0, peakHungryStreak: 0, recovered: false,
    finalFood: 0, explanation,
  });
  if (!Array.isArray(records) || records.length === 0 || records.length > rules.horizon + 1 || !records.every(validRecord)) {
    return fail('the campaign record is missing or out of bounds');
  }
  const ordered = [...records].sort((a, b) => a.season - b.season);
  const seasons = new Set        ();
  const inTotal                       = {food: 0, ore: 0, timber: 0, tools: 0};
  const outTotal                       = {food: 0, ore: 0, timber: 0, tools: 0};
  let streak = 0, peak = 0, collapsed = false, recovered = false;
  for (const r of ordered) {
    if (r.shipmentUnits > 0 && r.shipmentUnderTruce && !seasons.has(r.season)) {
      seasons.add(r.season);
    }
    if (r.shipmentUnderTruce) {
      for (const g of CAMPAIGN_GOODS) { inTotal[g] += r.inbound[g]; outTotal[g] += r.outbound[g]; }
    }
    if (r.hungryTowns > 0) streak += 1; else {
      if (collapsed) recovered = true;
      streak = 0;
    }
    peak = Math.max(peak, streak);
    if (streak >= rules.collapseStreak) collapsed = true;
  }
  const last = ordered[ordered.length - 1] ;
  const finished = last.season >= rules.horizon - 1;
  const shipmentSeasons = seasons.size;
  // Net imports count only where the player took in more of a good than it shipped out. Churn cancels to zero.
  const imported = CAMPAIGN_GOODS.reduce((a, g) => a + Math.max(0, inTotal[g] - outTotal[g]), 0);
  const exported = CAMPAIGN_GOODS.reduce((a, g) => a + outTotal[g], 0);
  const base = {shipmentSeasons, importedUnits: imported, exportedUnits: exported, peakHungryStreak: peak, recovered, finalFood: last.playerFood};

  if (streak >= rules.collapseStreak) {
    return Object.freeze({...base, status: 'lost'         , reason: 'collapse'         ,
      explanation: `${streak} hungry seasons in a row at season ${last.season}; the collapse was not cleared.`});
  }
  if (!finished) {
    return Object.freeze({...base, status: 'ongoing'         , reason: (recovered ? 'recovered' : 'in-progress')                  ,
      explanation: recovered ? 'A collapse was cleared by domestic choices; the campaign continues.' : 'The horizon has not ended.'});
  }
  if (shipmentSeasons === 0) {
    return Object.freeze({...base, status: 'lost'         , reason: 'no-movement'         ,
      explanation: 'No committed shipment moved under a truce, so promises alone cannot win.'});
  }
  const sustained = shipmentSeasons >= rules.shipmentSeasonsNeeded && imported >= rules.importUnitsNeeded &&
    last.playerFood >= rules.foodFloor;
  if (sustained) {
    return Object.freeze({...base, status: 'won'         , reason: 'sustained-treaty'         ,
      explanation: `${shipmentSeasons} shipment seasons under truce, ${imported} imported units, food ${last.playerFood}.`});
  }
  if (!last.truceActive && shipmentSeasons < rules.shipmentSeasonsNeeded) {
    return Object.freeze({...base, status: 'lost'         , reason: 'expired'         ,
      explanation: `The treaty lapsed after ${shipmentSeasons} shipment seasons; ${rules.shipmentSeasonsNeeded} were needed.`});
  }
  return Object.freeze({...base, status: 'lost'         , reason: 'short'         ,
    explanation: `Shipments ${shipmentSeasons}/${rules.shipmentSeasonsNeeded}, imports ${imported}/${rules.importUnitsNeeded}, food ${last.playerFood}/${rules.foodFloor}.`});
}

// ---- Real-world objective (V11 engine). The prototype reducer above is unchanged; this objective reads committed state only.
// A win needs a sustained treaty (shipments under truce on distinct seasons), the player's domestic food held at the end, and
// imported supplies: net imports of goods the player took in, at least REAL_IMPORT_UNITS (inbound minus outbound, per good).
// Trust is not part of the win. Quiet recovery raises trust with no trade at all (a control reached trust 6 with no truce in
// force), so trust cannot attribute an accomplishment to trade. Churn nets to zero, and exports do not import anything.
export const REAL_SHIPMENT_SEASONS = 3;
export const REAL_IMPORT_UNITS = 6;

                                
                                  
                                  
                                   
                              
                                    
                             
                               
 

export function reduceRealCampaign(records                           , rules                = DEFAULT_RULES)                {
  const fail = (explanation        )                => Object.freeze({status: 'lost'         , reason: 'invalid'         ,
    shipmentSeasons: 0, netImports: 0, peakHungryStreak: 0, finalFood: 0, explanation});
  if (!Array.isArray(records) || records.length === 0 || records.length > rules.horizon + 1 || !records.every(validRecord)) {
    return fail('the campaign record is missing or out of bounds');
  }
  const ordered = [...records].sort((a, b) => a.season - b.season);
  const seasons = new Set        ();
  const inTotal = none(), outTotal = none();
  let streak = 0, peak = 0, collapsed = false;
  for (const r of ordered) {
    if (r.shipmentUnits > 0 && r.shipmentUnderTruce) seasons.add(r.season);
    if (r.shipmentUnderTruce) for (const g of CAMPAIGN_GOODS) { inTotal[g] += r.inbound[g]; outTotal[g] += r.outbound[g]; }
    if (r.hungryTowns > 0) streak += 1; else streak = 0;
    peak = Math.max(peak, streak);
    if (streak >= rules.collapseStreak) collapsed = true;
  }
  const last = ordered[ordered.length - 1] ;
  const finished = last.season >= rules.horizon - 1;
  const netImports = CAMPAIGN_GOODS.reduce((a, g) => a + Math.max(0, inTotal[g] - outTotal[g]), 0);
  const base = {shipmentSeasons: seasons.size, netImports, peakHungryStreak: peak, finalFood: last.playerFood};
  if (streak >= rules.collapseStreak) {
    return Object.freeze({...base, status: 'lost'         , reason: 'collapse'         ,
      explanation: `${streak} hungry seasons in a row at season ${last.season}; the collapse was not cleared.`});
  }
  if (!finished) {
    return Object.freeze({...base, status: 'ongoing'         , reason: collapsed ? 'recovered'          : 'in-progress'         ,
      explanation: collapsed ? 'A collapse was cleared by domestic choices; the campaign continues.' : 'The horizon has not ended.'});
  }
  if (seasons.size === 0) {
    return Object.freeze({...base, status: 'lost'         , reason: 'no-movement'         ,
      explanation: 'No committed shipment under a truce involved the player, so promises alone cannot win.'});
  }
  const sustained = seasons.size >= rules.shipmentSeasonsNeeded && last.playerFood >= rules.foodFloor;
  if (sustained && netImports >= rules.importUnitsNeeded) {
    return Object.freeze({...base, status: 'won'         , reason: 'sustained-treaty'         ,
      explanation: `${seasons.size} shipment seasons under truce; ${netImports} net imported units; food ${last.playerFood}.`});
  }
  if (!last.truceActive && seasons.size < rules.shipmentSeasonsNeeded) {
    return Object.freeze({...base, status: 'lost'         , reason: 'expired'         ,
      explanation: `The treaty lapsed after ${seasons.size} shipment seasons; ${rules.shipmentSeasonsNeeded} were needed.`});
  }
  return Object.freeze({...base, status: 'lost'         , reason: 'short'         ,
    explanation: `Shipments ${seasons.size}/${rules.shipmentSeasonsNeeded}, net imports ${netImports}/${rules.importUnitsNeeded}, food ${last.playerFood}/${rules.foodFloor}.`});
}
