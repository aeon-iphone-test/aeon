// Opt-in rival production. The ordinary chooser is still responsible for territorial, food emergency and diplomacy actions.
import {depthGeography} from '../engine/depth-geography.mjs';
                                                        
import {potentials} from './depth.mjs';
import {legal} from './polity.mjs';
import {rivalRules} from './rival-era.mjs';
import {composeWithOrdinary, isRivalFocusSlot, planRivalFocus} from './rival-focus-proposal.mjs';
                                                                 

const key=({command}                 )=>command.type==='set-focus'
  ? `set-focus:${command.town}:${command.focus}`:JSON.stringify(command);
const chooseRivalProposals                                   =(world,realm,progress,limit,emergencyFarmPriorityFrom)=>{
  const ordinary=rivalRules.chooseRivalProposals(world,realm,progress,limit,emergencyFarmPriorityFrom);
  if(!ordinary.some(isRivalFocusSlot))return ordinary;
  const region=world.realms.find(row=>row.id===realm)?.state;
  if(!region)return ordinary;
  const season=depthGeography.season(world.turn);
  const towns=region.base.towns.filter(t=>t.youth+t.adults+t.elders>0).map(t=>({
    ...t,realm,town:t.id,potentials:potentials(region.base.world,depthGeography,t.tile,season),
  }));
  const protectedTowns=ordinary.flatMap(({command,motive})=>command.type==='set-focus'&&motive==='food-reserve'?[command.town]:[]);
  const context={season,technologies:progress.technologies,funded:region.civic.report.funded,
    routedTowns:region.base.routes.flatMap(row=>[row.from,row.to])};
  const plan=planRivalFocus(realm,towns,season,context,protectedTowns,limit);
  return Object.freeze(composeWithOrdinary(ordinary,plan.proposals,key,({command})=>
    legal(world,realm,command)===null&&rivalRules.gateRivalCommand(progress,command)===undefined)
    .map(({command,motive})=>Object.freeze({command,motive})));
};
export const rivalMarketRules           =Object.freeze({...rivalRules,chooseRivalProposals});
