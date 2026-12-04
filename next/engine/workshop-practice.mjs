import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {demandOf} from '../gameplay/depth.mjs';

export const WORKSHOP_PRACTICE='paid-workshop-practice-v1';
/** Opt-in only. Earn evidence, not knowledge, from a legally settled, fed workshop. */
export function permitWorkshopPractice(rules){
  return Object.freeze({...rules,observe(state,next,command){
    const progress=rules.observe(state,next,command);
    if(command.type!=='advance'||progress.achievements.includes('workshop-practice'))return progress;
    const before=state.world.realms[0]?.state.base,after=next.realms[0]?.state.base;
    if(!before||!after||next.turn!==state.world.turn+1)return progress;
    const ledger=after.ledger;
    const due=before.towns.reduce((n,t)=>n+demandOf(t.adults+t.youth+t.elders,geo.season(state.world.turn)),0);
    if(due===0||ledger.consumed.food!==due||ledger.produced.tools<3||
       ledger.consumed.ore<ledger.produced.tools||ledger.consumed.timber<ledger.produced.tools)return progress;
    return Object.freeze({...progress,achievements:Object.freeze([...progress.achievements,'workshop-practice'].sort())});
  }});
}
