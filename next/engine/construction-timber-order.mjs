// Opt-in construction timber order: pure validation of one explicit, season-bound order for the ordinary housing timber.
// It mutates nothing and holds no state. The fiscal port owns the single pending order and passes the minimum demand
// (exact town, exact season, exact amount) into the ordinary planner. Standard campaigns never issue these commands.
import {HOUSING_COST_TIMBER, HOUSING_MAX, HOUSING_STEP} from '../gameplay/depth.mjs';
                                                                  

export const CONSTRUCTION_ORDER_POLICY = 'construction-timber-order-v1';
export const CONSTRUCTION_ORDER_AMOUNT = HOUSING_COST_TIMBER;

                                                                                                         
                                                                                                     

                                      
                                                                                                         
                                                                     

                                        
                        
                                                                                                            
                                                                                             
                                                   
 

                                     
                                                                      
                                                    
                                          

const isInt = (n         )              => Number.isSafeInteger(n);
const ID = /^[A-Za-z0-9._-]{1,64}$/;
const OPEN_KEYS = ['type', 'id', 'town', 'amount', 'turn'];
const CANCEL_KEYS = ['type', 'id'];

/** Validates one order command against the exact season view. Unknown fields and other formats are refused. */
export function validateConstructionOrderCommand(command         , view                       )                          {
  const refuse = (reason        ) => Object.freeze({ok: false         , reason});
  if (typeof command !== 'object' || command === null || Array.isArray(command)) return refuse('Order is not a record.');
  const record = command                           ;
  const type = record.type;
  if (type === 'cancel-construction-timber-order') {
    const extra = Object.keys(record).filter(k => !CANCEL_KEYS.includes(k));
    if (extra.length) return refuse(`Unexpected cancel field: ${extra[0]}.`);
    if (typeof record.id !== 'string' || !ID.test(record.id)) return refuse('Invalid order id.');
    if (view.pending === null || view.pending.id !== record.id) return refuse('No pending order has that id.');
    return Object.freeze({ok: true         , kind: 'cancel'         , id: record.id});
  }
  if (type !== 'construction-timber-order') return refuse('Unknown construction order command.');
  const extra = Object.keys(record).filter(k => !OPEN_KEYS.includes(k));
  if (extra.length) return refuse(`Unexpected order field: ${extra[0]}.`);
  if (typeof record.id !== 'string' || !ID.test(record.id)) return refuse('Invalid order id.');
  if (!isInt(record.town) || record.town < 1 || record.town > 10_000) return refuse('Choose a town.');
  if (record.amount !== CONSTRUCTION_ORDER_AMOUNT) return refuse(`The order is exactly ${CONSTRUCTION_ORDER_AMOUNT} timber.`);
  if (!isInt(record.turn) || record.turn !== view.turn) return refuse('The order is stale: it belongs to another season.');
  if (view.pending !== null) return refuse('Only one construction order may be pending for a season.');
  if (view.playerProjectActive) return refuse('A player tool project is active; that decision is separate.');
  const town = view.realm1Towns.find(t => t.id === record.town);
  if (!town) return refuse('That town is not in the player realm.');
  if (town.housing + HOUSING_STEP > HOUSING_MAX) return refuse('Housing is at its maximum.');
  if (town.timber >= CONSTRUCTION_ORDER_AMOUNT) return refuse('The town already holds enough timber; no order is needed.');
  return Object.freeze({ok: true         , kind: 'open'         ,
    order: Object.freeze({id: record.id, town: record.town, amount: CONSTRUCTION_ORDER_AMOUNT, turn: record.turn})});
}

/**
 * The only wood demand an order may create: realm 1, its exact town, and the season it settles. The order is issued
 * before the advance, so it is validated against the pre-advance turn; the planner's draft world is already the settled
 * season (pre-advance turn + 1).
 */
export function constructionWoodDemandFor(pending                                )                         {
  return (world             ) => (realm         , town        )        =>
    pending !== null && realm === 1 && town === pending.town && world.turn === pending.turn + 1 ? CONSTRUCTION_ORDER_AMOUNT      : 0;
}
