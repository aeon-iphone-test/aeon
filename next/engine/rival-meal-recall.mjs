                                                  
import {MAX_AI_ACTIONS} from '../polity-contracts.mjs';
                                                      

                                
                        
                        
                         
                               
                             
 

/** Fill one unused ordinary action with a return to farming before a projected missed meal. */
export function appendRivalMealRecall(ordinary                     , towns                          ,
  limit        )                      {
  if (!Number.isInteger(limit) || limit > MAX_AI_ACTIONS || ordinary.length >= limit) return ordinary;

  const occupied = new Set        ();
  for (const {command} of ordinary) {
    if ('town' in command) occupied.add(command.town);
    if ('sponsor' in command && typeof command.sponsor === 'number') occupied.add(command.sponsor);
  }
  let best                           ;
  let mostMealsSaved = 0;
  for (const town of towns) {
    if (town.focus !== 'materials' || occupied.has(town.town)) continue;
    const saved = Math.min(town.currentMeal - town.stock, town.farmYield);
    if (saved <= 0) continue;
    if (saved > mostMealsSaved || (saved === mostMealsSaved && best && town.town < best.town)) {
      best = town;
      mostMealsSaved = saved;
    }
  }
  if (!best) return ordinary;
  return Object.freeze([...ordinary, Object.freeze({
    command: Object.freeze({type: 'set-focus', town: best.town, focus: 'food'}),
    motive: 'food-reserve',
  }         )]);
}
