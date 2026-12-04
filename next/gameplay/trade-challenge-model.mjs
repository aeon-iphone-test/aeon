// gameplay/trade-challenge-model.mts: a pure production model of the trade challenge. It projects the committed per-season records
// (CampaignRecord[], as produced by the real V11 adapter) through the existing real objective, reduceRealCampaign. It adds no
// rules, no thresholds, and no shipments. Input is read-only; output is frozen.
//
// The reason names the verified deficit: shipments, net imports, or food, read from the records. It names a collapse or a
// recovery only when the records show one. The next action is chosen from the same evidence, so no decision is hidden.
                                                         
import {reduceRealCampaign, CAMPAIGN_HORIZON, REAL_SHIPMENT_SEASONS, REAL_IMPORT_UNITS, DEFAULT_RULES} from './trade-campaign.mjs';

                                                                   
                             
                                                              
                                                                                               
                                                                                            
                                                                                 
                                                                                                   
                                                                                             
                                                                                     
                                                                    
                                                                                                         
                                                                 
                            // the records are missing or out of bounds

                             
                          
                                                                                  
 

                                           
                                   
                                                                 
                                                                                                       
                                                                                                            
                                                                                                
                                                                 
                                   
                                                                                                     
                                    
                            
 

const ORDER = ['shipments', 'imports', 'food']         ;

// Projects the records. Pure: the input is not changed, and the output is frozen.
export function projectTradeChallenge(records                           )                           {
  if (!Array.isArray(records) || records.length === 0) {
    return Object.freeze({
      status: 'empty', seasons: 0, shipmentSeasons: 0, netImports: 0, food: 0, horizon: CAMPAIGN_HORIZON,
      reason: 'no-records', deficits: Object.freeze([]), peakHungryStreak: 0,
      next: Object.freeze({action: 'Found your first settlement on a site with food.',
        because: 'No season is recorded yet; a campaign starts with a settlement.'}),
    });
  }
  const objective = reduceRealCampaign(records, DEFAULT_RULES);
  const seasons = records.length;
  const shipmentSeasons = objective.shipmentSeasons;
  const netImports = objective.netImports;
  const food = objective.finalFood;

  // The verified deficits, in the fixed order. Each is read from the same numbers the objective used.
  const deficits           = [];
  if (shipmentSeasons < REAL_SHIPMENT_SEASONS) deficits.push('shipments');
  if (netImports < REAL_IMPORT_UNITS) deficits.push('imports');
  if (food < DEFAULT_RULES.foodFloor) deficits.push('food');

  const base = {seasons, shipmentSeasons, netImports, food, horizon: CAMPAIGN_HORIZON, peakHungryStreak: objective.peakHungryStreak,
    deficits: Object.freeze(ORDER.filter(d => deficits.includes(d)))                     };

  if (objective.reason === 'invalid') {
    return Object.freeze({...base, status: 'lost'         , reason: 'invalid'         ,
      next: Object.freeze({action: 'Fix the season records: they are missing or out of bounds.', because: objective.explanation})});
  }
  if (objective.status === 'won') {
    return Object.freeze({...base, status: 'won'         , reason: 'sustained-treaty'         ,
      next: Object.freeze({action: 'The challenge is met. Keep the towns fed and the treaty open.', because: objective.explanation})});
  }
  if (objective.reason === 'collapse') {
    return Object.freeze({...base, status: 'lost'         , reason: 'food-collapse'         ,
      next: Object.freeze({action: 'Return every town to food focus now, and keep the treaty open.',
        because: `${objective.peakHungryStreak} hungry seasons in a row; food is ${food}.`})});
  }
  if (objective.reason === 'no-movement') {
    const truceEver = records.some(r => r.truceActive);
    return Object.freeze({...base, status: 'lost'         , reason: 'no-trade'         ,
      next: Object.freeze({
        action: truceEver ? 'Keep a truce open long enough to ship: no committed shipment has moved yet.'
          : 'Offer a truce to a neighbour within eight tiles.',
        because: truceEver ? 'A truce was active, but no shipment involving you was committed.'
          : 'No truce has been in force, so no shipment can move.'})});
  }
  if (objective.reason === 'expired') {
    return Object.freeze({...base, status: 'lost'         , reason: 'treaty-expired'         ,
      next: Object.freeze({action: 'Renew the treaty before it lapses.',
        because: `The treaty lapsed after ${shipmentSeasons} shipment seasons; ${REAL_SHIPMENT_SEASONS} were needed.`})});
  }
  if (objective.reason === 'recovered') {
    return Object.freeze({...base, status: 'ongoing'         , reason: 'recovering'         ,
      next: Object.freeze({action: 'Keep food focus until the reserve refills.',
        because: `A collapse of ${objective.peakHungryStreak} seasons was cleared; food is ${food}.`})});
  }
  if (objective.reason === 'in-progress') {
    return Object.freeze({...base, status: 'ongoing'         , reason: 'in-progress'         ,
      next: Object.freeze({action: 'Continue the plan; the horizon has not ended.',
        because: `${seasons} of ${CAMPAIGN_HORIZON} seasons recorded.`})});
  }
  // A short challenge: name the first verified deficit, in the fixed order. A short result with no verified deficit cannot
  // occur under the objective; if it ever did, the model fails closed rather than naming a deficit that is not there.
  const first = deficits[0];
  if (first === undefined) {
    return Object.freeze({...base, status: 'lost'         , reason: 'invalid'         ,
      next: Object.freeze({action: 'Check the records: a short result without a verified deficit cannot be explained.', because: objective.explanation})});
  }
  const reason                  = first === 'shipments' ? 'shipment-deficit' : first === 'imports' ? 'import-deficit' : 'food-deficit';
  const actions                             = {
    'shipment-deficit': {action: 'Keep the treaty open so that shipments move on more seasons.',
      because: `${shipmentSeasons} of ${REAL_SHIPMENT_SEASONS} shipment seasons under truce.`},
    'import-deficit': {action: 'Put one town on materials while keeping the treaty, so there is a need to import against.',
      because: `${netImports} of ${REAL_IMPORT_UNITS} net imported units.`},
    'food-deficit': {action: 'Hold food focus until the food floor is reached.',
      because: `Food is ${food}, below the floor of ${DEFAULT_RULES.foodFloor}.`},
  };
  return Object.freeze({...base, status: 'lost'         , reason, next: Object.freeze(actions[reason] )});
}
