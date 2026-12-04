// gameplay/rival-workshop-transient.mts: an experimental one-turn workshop job policy for rival towns (local, pure). Facts in, a frozen
// decision out. No engine import, no mutation, no randomness, no clock. It proposes one existing legal command, set-focus craft, for
// one town per realm per turn. The job is meant to be transient: the focus that was in force before the job must be restored after
// that turn's production, in the same transaction. That restore is not a policy output. It belongs to the production tick, which is
// owned by DOT. This module only decides admission; the test harness prototypes the restore outside the branch.
//
// Admission, per town (every condition is read from the recorded state; nothing is forecast):
//   1. A rival realm (2 or 3), a living town, not hungry (no hunger warning).
//   2. Not already on craft, and not already holding a tool reserve plus one (tools <= PROJECT_TOOL_RESERVE, so a run can create an
//      excess above the reserve).
//   3. Food guard for the job season: stock covers this season's demand, because the job produces no food and this season's
//      consumption comes from stock. The restore returns the town to its focus for the next season.
//   4. Workforce: at least one craft run (floor(workers / 2) >= 1), and ore >= 1.
//   5. Actual run count with the engine's formula: runs = min(floor(workers / 2), ore, timber). The project timber must survive it:
//      timber - runs >= PROJECT_TIMBER_RESERVE.
//   6. A real excess: tools + runs - PROJECT_TOOL_RESERVE >= 1. A job that creates no tool above the equivalent project reserve is
//      not admitted.
// Composition: at most one candidate per realm per turn. It replaces only a same-town productive-land set-focus, or takes a spare
// slot when the ordinary list is shorter than the limit. Ordinary items are never dropped, reordered or displaced, and the limit is
// never raised.
                                                         
import {demandOf, workersOf} from './depth.mjs';

export const TRANSIENT_VERSION = 'rival-workshop-transient-v1-experimental';
export const RIVAL_REALMS_TRANSIENT = [2, 3]         ;
export const PROJECT_TOOL_RESERVE = 2;    // the tools an equivalent tool-built project holds in reserve
export const PROJECT_TIMBER_RESERVE = 2;  // the timber an equivalent tool-built project keeps

                                
                                                                       
                                                                           
                                                                                        
                                                                                                                  
 

                                                                                                                                            
                                                                                                               

                                     
                                                                                             
                                                                          
                                                                    
                                                                                  
                                                                                                 
                                     
 

                                    
                                                                            
                                                                                                   
 

const people = (t                                                 ) => t.youth + t.adults + t.elders;

// The food guard. 'one-season' (the prototype default): stock covers this season's demand, the only consumption the job causes.
// 'two-season' (a narrower alternative): stock also covers next season's demand, the season in which the restored town must feed itself.
                                                    
export function transientTown(t               , season        , ownedTowns                   , guard            = 'one-season')                    {
  const keep = (reason                    )                    =>
    Object.freeze({version: TRANSIENT_VERSION, realm: t.realm, season, candidate: null, reason});
  if (!(RIVAL_REALMS_TRANSIENT                     ).includes(t.realm)) return keep('not-a-rival');
  const p = people(t);
  if (p <= 0) return keep('no-living-town');
  if (t.warnings.includes('hunger')) return keep('hungry');
  if (t.focus === 'craft') return keep('already-craft');
  if (ownedTowns.includes(t.town)) return keep('owned-by-ordinary');
  if (t.stocks.tools > PROJECT_TOOL_RESERVE) return keep('tool-reserve-held');
  const next = ((season + 1) % 4)          ;
  const need = guard === 'two-season' ? demandOf(p, season) + demandOf(p, next) : demandOf(p, season);
  if (t.stocks.food < need) return keep('food-guard');
  const capacity = Math.floor(workersOf(t) / 2);
  if (capacity < 1) return keep('no-workforce');
  if (t.stocks.ore < 1) return keep('ore-short');
  const runs = Math.min(capacity, t.stocks.ore, t.stocks.timber);   // the engine's own formula, no reservation inside the run count
  if (t.stocks.timber - runs < PROJECT_TIMBER_RESERVE) return keep('project-timber-would-be-spent');
  const toolsAfter = t.stocks.tools + runs;
  const excess = toolsAfter - PROJECT_TOOL_RESERVE;
  if (excess < 1) return keep('no-excess');
  const candidate                     = Object.freeze({realm: t.realm, town: t.town, tile: t.tile, from: t.focus, runs, toolsAfter, excess,
    command: Object.freeze({type: 'set-focus'         , town: t.town, focus: 'craft'         }), motive: 'productive-land'         });
  return Object.freeze({version: TRANSIENT_VERSION, realm: t.realm, season, candidate, reason: 'candidate'});
}

// One candidate per realm per turn: the lowest eligible town id (deterministic).
export function transientForRealm(realm        , towns                          , season        , ownedTowns                   ,
  guard            = 'one-season')                    {
  for (const t of [...towns].sort((a, b) => a.town - b.town)) {
    const d = transientTown({...t, realm}, season, ownedTowns, guard);
    if (d.candidate) return d;
  }
  return Object.freeze({version: TRANSIENT_VERSION, realm, season, candidate: null, reason: 'no-candidate'});
}

                                        
                                                                                             
                          
 

export function composeTransient                                 (ordinary              , candidate                           , limit        ) 
                                                                                                                               {
  if (!candidate) return Object.freeze({list: Object.freeze([...ordinary]), how: 'none'         });
  if (ordinary.some(i => i.command.town === candidate.town)) {
    const idx = ordinary.findIndex(i => i.command.type === 'set-focus' && i.command.town === candidate.town && i.motive === 'productive-land');
    if (idx < 0) return Object.freeze({list: Object.freeze([...ordinary]), how: 'no-slot'         });
    const out                                = [...ordinary];
    out[idx] = candidate;
    return Object.freeze({list: Object.freeze(out), how: 'replaced-same-town'         });
  }
  if (ordinary.length < limit) return Object.freeze({list: Object.freeze([...ordinary, candidate]), how: 'spare-slot'         });
  return Object.freeze({list: Object.freeze([...ordinary]), how: 'no-slot'         });
}

/** Estimate whether buying one or two real timber could unlock a safe normal job.
 * Quotes are only requests, not permissions to spend or a promise of a future queue slot.
 */
export function rivalWorkshopRestockTarget(realm       ,towns                         ,season       ){
  for(const t of [...towns].sort((a,b)=>a.town-b.town)){
    const actual={...t,realm};
    if(transientTown(actual,season,[],'two-season').candidate)continue;
    for(const addition of [1,2]){
      const target=t.stocks.timber+addition;
      if(transientTown({...actual,stocks:{...t.stocks,timber:target}},season,[],'two-season').candidate)
        return Object.freeze({town:t.town,target});
    }
  }
  return undefined;
}
