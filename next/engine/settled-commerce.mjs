import {TRADE_GOODS} from '../gameplay/interrealm-trade.mjs';
import {MAX_MARKET_INPUT} from './market-ranking.mjs';
import {requireValid} from './validation.mjs';
                                                          

                             
              
                                                                                                     
                                                                  
   
const bounded = (n       ) => Number.isSafeInteger(n) && n>=0 && n<=MAX_MARKET_INPUT;

/** Accept the official settled batch, independent of which offer was selected first. */
export function readFirstCommerceClose(audit                    ) {
  if (audit === null) return null;
  requireValid(bounded(audit.turn) && audit.lots.length<=2,'Invalid native commerce close.');
  const purchases = [];
  const sales = [];
  for (const {offer,units,cost} of audit.lots) {
    const from = offer.from.realm;
    const to = offer.to.realm;
    requireValid([1,2,3].includes(from) && [1,2,3].includes(to) && from!==to &&
      TRADE_GOODS.includes(offer.good) && bounded(units) && units>0 && bounded(cost) && cost>0,
    'Invalid settled commerce lot.');
    if (from!==1 && to!==1) continue;
    const lot = Object.freeze({partner:from===1 ? to : from,good:offer.good,units,credits:cost});
    if (from===1) sales.push(lot);
    else purchases.push(lot);
  }
  return Object.freeze({kind:'observed'         ,turn:audit.turn,purchases:Object.freeze(purchases),sales:Object.freeze(sales)});
}

