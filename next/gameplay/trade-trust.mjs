// gameplay/trade-trust.mts: D8 bilateral trust from committed shipments. Pure and isolated: integer inputs in, a trust result
// and an attributable reason out. No engine import, no Date, no Math.random, no I/O, no mutation of inputs.
//
// Evidence is only what was committed: a receipt with delivered units under an active truce. A promise is not evidence.
// The policy never penalises a limit that stopped a shipment (reserve, full, capacity, no deficit): those are neutral.
// Trust rises by at most one per eligible pair per distinct season, and saturates at the existing 0 to 6 range.
// Quiet diplomacy recovery and erosion stay in the existing rules (gameplay/polity.mts afterTurn). This module only emits the
// shipment delta and the last eligible season, which the engine persists separately.
//
// Research basis: Victoria 3 market diary (reducing trade micromanagement). Used as a design principle: trust rewards
// observed, meaningful shipments, not exact quantity tweaking. No mechanics, text or code copied. Source not read here.

export const TRUST_BOUND_MIN = 0;
export const TRUST_BOUND_MAX = 6;
export const RECEIPTS_MAX = 64;          // a bounded collection of committed receipts per evaluation
export const SEASON_MAX = 10_000;
export const UNITS_MAX = 10_000;

// The reasons a receipt is refused, and the reason an evaluation is attributed to.
                                                                                                            
                                                                                               

// A committed receipt: what the engine recorded when a lane's delivery was committed.
                               
                             
                           
                          
                                                   
                            
                          
                                                                        
                                                                                                                                  
                                                                                           
                                                                                                                   
 

// The bilateral relation as the engine holds it, plus the last season trade evidence counted for the pair.
                               
                     
                     
                         
                                                                                                         
                                                                                                                 
 

                              
                     
                     
                               
                              
                                                                                                  
                                                                                                                       
                                                                                                    
                               
                                                                                                              
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// Refusal counts in a fixed key order, so the same receipts always give the same bytes.
function sortedRefusals(counts                                         )                                                    {
  const out                                          = {};
  for (const k of Object.keys(counts).sort()                    ) out[k] = counts[k];
  return Object.freeze(out);
}

const SHIPMENT_REASONS                                      = new Set(['complete', 'target', 'reserve', 'full', 'capacity']);

function validReceipt(r              )          {
  return isInt(r.fromRealm, 0, 99) && isInt(r.toRealm, 0, 99) && r.fromRealm !== r.toRealm &&
    isInt(r.season, 0, SEASON_MAX) && isInt(r.fromTown, 0, UNITS_MAX) && isInt(r.toTown, 0, UNITS_MAX) &&
    isInt(r.delivered, 0, UNITS_MAX) && typeof r.truceActive === 'boolean' &&
    ['food', 'wood', 'ore', 'tools'].includes(r.good) && (r.quote === undefined || isInt(r.quote, 25, 400));
}

function validRelation(rel              )          {
  return isInt(rel.a, 0, 99) && isInt(rel.b, 0, 99) && rel.a !== rel.b && isInt(rel.trust, TRUST_BOUND_MIN, TRUST_BOUND_MAX) &&
    isInt(rel.until, 0, SEASON_MAX) && isInt(rel.lastEligibleSeason, -1, SEASON_MAX);
}

// The identity of one committed event. Equal identities are the same event, however often they arrive.
export function receiptIdentity(r              )         {
  return [r.fromRealm, r.toRealm, r.season, r.good, r.fromTown, r.toTown, r.delivered, r.reason].join('|');
}

// Evaluates one bilateral pair against the committed receipts. Pure and order invariant.
export function trustFromReceipts(rel              , receipts                         )              {
  const refused                                          = {};
  const bump = (k                ) => { refused[k] = (refused[k] ?? 0) + 1; };
  const fail = (reason             )              => Object.freeze({
    a: rel.a, b: rel.b, trustBefore: rel.trust, trustAfter: rel.trust, delta: 0,
    lastEligibleSeason: rel.lastEligibleSeason, counted: Object.freeze([]), reason,
    refused: sortedRefusals(refused),
  });
  if (!validRelation(rel) || !Array.isArray(receipts) || receipts.length > RECEIPTS_MAX ||
    !receipts.every(r => r && typeof r === 'object' && validReceipt(r))) {
    return fail('invalid');
  }
  if (receipts.length === 0) return fail('no-receipts');

  const pairKey = (x        , y        ) => (x < y ? `${x}-${y}` : `${y}-${x}`);
  const want = pairKey(rel.a, rel.b);
  const seen = new Set        ();
  const seasons = new Set        ();
  for (const r of receipts) {
    if (pairKey(r.fromRealm, r.toRealm) !== want) { bump('other-pair'); continue; }
    const id = receiptIdentity(r);
    if (seen.has(id)) { bump('duplicate'); continue; }
    seen.add(id);
    if (r.delivered === 0 || !SHIPMENT_REASONS.has(r.reason)) { bump('promise-only'); continue; }
    if (!r.truceActive) { bump('no-truce'); continue; }
    if (r.season >= rel.until) { bump('expired'); continue; }
    if (r.season <= rel.lastEligibleSeason) { bump('stale'); continue; }
    seasons.add(r.season);
  }

  const counted = [...seasons].sort((x, y) => x - y);
  // +1 per distinct eligible season, saturating at the top of the range.
  const trustAfter = Math.min(TRUST_BOUND_MAX, rel.trust + counted.length);
  const delta = trustAfter - rel.trust;
  const lastEligibleSeason = counted.length > 0 ? Math.max(rel.lastEligibleSeason, counted[counted.length - 1] ) : rel.lastEligibleSeason;
  const reason              = delta > 0 ? 'shipment' : counted.length > 0 ? 'saturated' : 'no-shipment';
  return Object.freeze({
    a: rel.a, b: rel.b, trustBefore: rel.trust, trustAfter, delta, lastEligibleSeason,
    counted: Object.freeze(counted), reason, refused: sortedRefusals(refused),
  });
}
