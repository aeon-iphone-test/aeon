// gameplay/market-payment.mts: an optional, bounded fiscal settlement for one completed trade. Pure: integers and frozen records
// in, a frozen settlement out. No engine import, no mutation, no randomness, no clock, no persistence, no mint. It changes no
// market score, no stock, no trust, and no treasury outside the two accounts it is given.
//
// Terms, all integers:
//   cost        = ceil(delivered x quote / 100)       one bounded amount for the whole trade; quote 100 is neutral
//   reserve     = the protected civic reserve: the cost of the first administrative-slot-many programs the realm holds
//                 (the same PROGRAM_COST rule the region uses), which the realm keeps for its funded programs
//   available   = max(0, treasury - reserve)           the most the buyer may spend
// The buyer pays exactly the cost, and the seller receives exactly the same cost. Nothing is created or destroyed. A payment
// needs an eligible, completed, truce-backed receipt that has not already been settled. Transport friction is ranking effort
// only: it is reported, never deducted from either account, until a real receiving account exists.
// A refusal changes nothing and carries no penalty: both accounts come back exactly as they were.
import {PROGRAM_COST, adminSlots} from './region.mjs';

export const PAY_BOUND = 10_000;
export const QUOTE_MIN = 25;
export const QUOTE_MAX = 400;
export const QUOTE_NEUTRAL = 100;
export const MAX_PAYMENT = 1_000;        // the most a single trade may cost
export const SHIPMENT_REASONS = ['complete', 'target', 'reserve', 'full', 'capacity', 'no-deficit']         ;
                                                             
export const PROGRAMS = Object.keys(PROGRAM_COST)                                    ;

                               
                         
                            
                                                                                     
                                                                                        
 

// One committed trade, as the engine records it. `reason` is null when the promise was met in full.
                                 
                             
                                                                      
                                                                       
                             
                            
                                         
                        
                                                                                                             
 

                               
                                                                                                                
                                                                                          
                                                                    
                                                                  
                                                                                        
                              // the buyer could cover the cost, but only by spending its protected reserve

                             
                            
                                             
                             
                                                                                    
                                                                                           
                                                                                              
                                                                                                          
                                                                                                 
                                                                                                  
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// The protected reserve: the programs the realm would fund next, up to its administrative slots, each at its real cost.
export function reserveOf(account              )         {
  const slots = adminSlots(account.people);
  return account.priorities.slice(0, slots).reduce((sum, p) => sum + (PROGRAM_COST[p                             ] ?? 0), 0);
}

function validAccount(a              )          {
  return isInt(a.realm, 0, 99) && isInt(a.treasury, 0, PAY_BOUND) && isInt(a.people, 0, PAY_BOUND) &&
    Array.isArray(a.priorities) && a.priorities.every(p => (PROGRAMS            ).includes(p)) && a.priorities.length <= 3;
}

function validTrade(t                )          {
  return typeof t.receiptId === 'string' && t.receiptId.length > 0 && t.receiptId.length <= 64 &&
    isInt(t.seller, 0, 99) && isInt(t.buyer, 0, 99) && t.seller !== t.buyer &&
    isInt(t.delivered, 0, PAY_BOUND) && isInt(t.promised, 0, PAY_BOUND) && t.delivered <= t.promised &&
    isInt(t.turn, 0, PAY_BOUND) && (t.truceUntil === null || isInt(t.truceUntil, 0, PAY_BOUND)) &&
    (t.reason === null || (SHIPMENT_REASONS                     ).includes(t.reason));
}

// The indicative quote used for the cost. Passed in: the caller reads it from the local market model, so this module never
// invents a price. Out of range is invalid, not clamped.
function validQuote(q        )          {
  return isInt(q, QUOTE_MIN, QUOTE_MAX);
}

// The settlement of one completed trade. Pure: both accounts are returned as new frozen records.
export function settleTrade(trade                , buyerAccount              , sellerAccount              , quote        ,
  alreadySettled         , pathCost = 0)             {
  const frozenBuyer = Object.freeze({...buyerAccount, priorities: Object.freeze([...buyerAccount.priorities])})                ;
  const frozenSeller = Object.freeze({...sellerAccount, priorities: Object.freeze([...sellerAccount.priorities])})                ;
  const receiptId = typeof trade?.receiptId === 'string' ? trade.receiptId : '';
  const refuse = (refusal                   , reserve = 0, available = 0)             => Object.freeze({
    settled: false, refusal, receiptId, cost: 0, reserve, available, rankingEffort: isInt(pathCost, 0, PAY_BOUND) ? pathCost : 0,
    buyer: frozenBuyer, seller: frozenSeller,
  });
  if (!validTrade(trade) || !validAccount(buyerAccount) || !validAccount(sellerAccount) || !validQuote(quote) ||
    !isInt(pathCost, 0, PAY_BOUND) || typeof alreadySettled !== 'boolean') {
    return refuse('invalid-terms');
  }
  if (buyerAccount.realm !== trade.buyer || sellerAccount.realm !== trade.seller) return refuse('invalid-terms');
  if (trade.delivered === 0 || trade.delivered > trade.promised) return refuse('not-completed');
  if (trade.reason !== null && trade.delivered === trade.promised) return refuse('invalid-terms');
  if (trade.truceUntil === null || trade.truceUntil <= trade.turn) return refuse('no-truce');
  if (alreadySettled) return refuse('already-settled');

  const cost = Math.ceil((trade.delivered * quote) / QUOTE_NEUTRAL);
  if (cost > MAX_PAYMENT) return refuse('invalid-terms');
  const reserve = reserveOf(buyerAccount);
  const available = Math.max(0, buyerAccount.treasury - reserve);
  if (buyerAccount.treasury < cost) return refuse('insufficient-treasury', reserve, available);
  if (cost > available) return refuse('would-invade-reserve', reserve, available);

  const buyer = Object.freeze({...frozenBuyer, treasury: buyerAccount.treasury - cost})                ;
  const seller = Object.freeze({...frozenSeller, treasury: sellerAccount.treasury + cost})                ;
  return Object.freeze({settled: true, refusal: null, receiptId, cost, reserve, available, rankingEffort: pathCost, buyer, seller});
}

// The total money held by two accounts. A settlement conserves it exactly.
export function heldBy(...accounts                         )         {
  return accounts.reduce((sum, a) => sum + a.treasury, 0);
}
