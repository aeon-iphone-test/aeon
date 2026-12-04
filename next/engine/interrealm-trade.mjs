import {array, integer, record, requireValid} from './validation.mjs';

export const MAX_TRADE_VALUE = 65_535;
export const MAX_TRADE_LANES = 256;

                                                          
                                                                                   

                             
                               
                                 
                                    
                                     
                                       
                                 
                                
 

                            
                         
                        
 

                                               
                           
                         
                           
 

                                  
                            
                             
                               
                                
                               
                                     
                                    
 

                                                                                                          
                                                                                                  

                              
                                                
                                             
 

const quantities = ['sourceStock', 'sourceReserve', 'destinationStock', 'destinationTarget',
  'destinationCapacity', 'routeCapacity']         ;
const termKeys = [...quantities, 'truceActive']         ;
const goods = ['food', 'ore', 'tools', 'wood']         ;

function validTerms(fields                         )       {
  requireValid(quantities.every(key => integer(fields[key], 0, MAX_TRADE_VALUE)) &&
    typeof fields.truceActive === 'boolean', 'Trade requires bounded nonnegative integers and a boolean truce.');
}

function settle(terms            , source        , destination        )                  {
  const promised = terms.routeCapacity;
  const reserve = Math.max(0, source - terms.sourceReserve);
  const room = Math.max(0, terms.destinationCapacity - destination);
  const deficit = Math.max(0, terms.destinationTarget - destination);
  const delivered = terms.truceActive ? Math.min(reserve, room, deficit, promised) : 0;
  let reason              = 'capacity';
  if (!terms.truceActive) reason = 'truce';
  else if (delivered === 0 || delivered < promised) {
    // A stable explanation for ties between binding constraints.
    if (reserve === delivered) reason = 'reserve';
    else if (room === delivered) reason = 'full';
    else if (deficit === delivered) reason = 'no-deficit';
  }
  return Object.freeze({promised, delivered, reason, sourceBefore: source, sourceAfter: source - delivered,
    destinationBefore: destination, destinationAfter: destination + delivered});
}

export function settleInterrealmTrade(terms            )                  {
  record(terms, termKeys);
  validTerms(terms);
  return settle(terms, terms.sourceStock, terms.destinationStock);
}

function validateTown(value         )                             {
  record(value, ['realm', 'town']);
  requireValid(integer(value.realm, 1, MAX_TRADE_VALUE) && integer(value.town, 1, MAX_TRADE_VALUE),
    'Trade town IDs must be bounded positive integers.');
}

function validateLane(value         )                             {
  record(value, [...termKeys, 'from', 'to', 'good']);
  validTerms(value);
  validateTown(value.from);
  validateTown(value.to);
  requireValid(value.from.realm !== value.to.realm && goods.some(good => good === value.good),
    'Trade requires different realms and a supported good.');
}

function compareTown(a           , b           )         {
  return a.realm - b.realm || a.town - b.town;
}

function compareGood(a           , b           )         {
  return goods.indexOf(a) - goods.indexOf(b);
}

function compareLane(a           , b           )         {
  return compareTown(a.from, b.from) || compareTown(a.to, b.to) || compareGood(a.good, b.good);
}

                
                                                                  
                   
                  
                    
  

function account(accounts                      , site           , good           , stock        )          {
  const key = [site.realm, site.town, good].join('/');
  const existing = accounts.get(key);
  if (existing) {
    requireValid(existing.before === stock, 'Inconsistent opening stock for town and good.');
    return existing;
  }
  const entry = {site: Object.freeze({realm: site.realm, town: site.town}), good, before: stock, after: stock};
  accounts.set(key, entry);
  return entry;
}

/** Settle each directed lane once against the shared balances in canonical order. */
export function settleInterrealmTrades(lanes                      )              {
  array(lanes, MAX_TRADE_LANES);
  requireValid(Object.getPrototypeOf(lanes) === Array.prototype, 'Expected an ordinary trade-lane array.');
  for (const lane of lanes) validateLane(lane);
  const sorted = [...lanes].sort(compareLane);
  const accounts = new Map                 ();
  const prepared = sorted.map((lane, index) => {
    requireValid(index === 0 || compareLane(sorted[index - 1], lane) !== 0, 'Duplicate directed trade lane.');
    const source = account(accounts, lane.from, lane.good, lane.sourceStock);
    const destination = account(accounts, lane.to, lane.good, lane.destinationStock);
    requireValid(source.reserve === undefined || source.reserve === lane.sourceReserve,
      'Inconsistent source reserve for town and good.');
    requireValid(destination.target === undefined ||
      (destination.target === lane.destinationTarget && destination.capacity === lane.destinationCapacity),
      'Inconsistent destination limits for town and good.');
    source.reserve = lane.sourceReserve;
    destination.target = lane.destinationTarget;
    destination.capacity = lane.destinationCapacity;
    return {lane, source, destination};
  });
  const deliveries = prepared.map(({lane, source, destination})                => {
    const result = settle(lane, source.after, destination.after);
    source.after = result.sourceAfter;
    destination.after = result.destinationAfter;
    return Object.freeze({...result, from: source.site, to: destination.site, good: lane.good});
  });
  const balances = [...accounts.values()]
    .sort((a, b) => compareTown(a.site, b.site) || compareGood(a.good, b.good))
    .map(({site, good, before, after}) => Object.freeze({...site, good, before, after}));
  return Object.freeze({deliveries: Object.freeze(deliveries), balances: Object.freeze(balances)});
}
