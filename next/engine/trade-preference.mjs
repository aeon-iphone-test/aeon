import {laneKey, rankTrade, TRADE_GOODS} from '../gameplay/interrealm-trade.mjs';
                                                                         
import {array, requireValid} from './validation.mjs';

export const TRADE_PREFERENCES = Object.freeze(['balanced', 'food-security', 'materials', 'surplus-exports']         );
                                                                                                                    

export function isTradePreference(value         , allowHold=false)                           {
  return (allowHold && (value==='hold-imports'||value==='retain-tools'||value==='food-and-tools')) || TRADE_PREFERENCES.some(preference => preference === value);
}
export const favorsFood=(value                          )=>value==='food-security'||value==='food-and-tools';
export const keepsTools=(value                          )=>value==='retain-tools'||value==='food-and-tools';
// Match the season planner’s 64 routed paths, each with at most one lane per good.
export const MAX_PREFERENCE_LANES = 64 * TRADE_GOODS.length;
const PLAYER = 1;

/**
 * A rank pass over the authoritative season's candidate lanes. Reuse the
 * current ranker for eligibility, amounts, explanations and ties.
 */
export function rankTradeWithPreference(lanes                      , preference                  = 'balanced')          {
  array(lanes, MAX_PREFERENCE_LANES);
  requireValid(Object.getPrototypeOf(lanes) === Array.prototype, 'Expected an ordinary candidate array.');
  requireValid(isTradePreference(preference), 'Unknown trade preference.');
  const normal = rankTrade(lanes);
  if (!normal.chosen || preference === 'balanced') return normal;

  const normalId = normal.chosen.id;
  const normallyChosen = lanes.find(lane => laneKey(lane) === normalId);
  if (normallyChosen?.from.realm !== PLAYER && normallyChosen?.to.realm !== PLAYER) return normal;

  const positive = new Map(normal.explained.filter(row => row.eligible && row.delivered > 0)
    .map(row => [row.id, row]));
  const preferred = lanes.filter(lane=>positive.has(laneKey(lane))&&
    (preference==='surplus-exports'?lane.from.realm===PLAYER:
      lane.to.realm===PLAYER&&(preference==='food-security'?lane.good==='food':lane.good!=='food')));
  if (preferred.length === 0) return normal;

  const winner = rankTrade(preferred).chosen;
  const chosen = winner && positive.get(winner.id);
  requireValid(chosen, 'Preferred delivery was not in the eligible set.');
  return Object.freeze({chosen, explained: normal.explained});
}
