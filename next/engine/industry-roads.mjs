import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {demandOf,workersOf} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';

const pop=t=>t.adults+t.youth+t.elders;
export function reserveIndustrialRoads(world,rival,proposals,limit){
 const {id,progress}=rival;
 if(progress.objective!=='achieved'||!progress.technologies.includes('freight-scheduling'))return proposals;
 const {base,civic}=world.realms.find(r=>r.id===id).state,people=base.towns.reduce((n,t)=>n+pop(t),0),
  season=geo.season(base.turn),next=geo.season(base.turn+1);
 const needsRoad=people>0&&!base.towns.some(t=>t.warnings.includes('hunger'))&&base.routes.some(r=>{
  if(r.good!=='tools'||r.load!=='tools-order'||r.capacity<=0)return false;
  const from=base.towns.find(t=>t.id===r.from),to=base.towns.find(t=>t.id===r.to);
  return from&&to&&pop(from)>0&&pop(to)>0&&from.housing-pop(from)>=2&&to.housing-pop(to)<=1&&to.stocks.timber>=2&&
   to.stocks.tools<2&&from.focus!=='food'&&from.stocks.ore>=1&&from.stocks.timber>=3&&workersOf(from)>=2&&
   from.stocks.food>=demandOf(pop(from),season)+demandOf(pop(from),next)&&
   base.routes.some(q=>q.from===to.id&&q.to===from.id&&q.good==='food'&&q.lastShipped>0);
 });
 const planned=proposals.filter(x=>x.command.type==='set-programs');
 if(planned.length>1)return proposals;
 const task=planned[0],priorities=task?.command.priorities??civic.priorities;
 const budget=priorities.filter(x=>x!=='roads').reduce((n,p)=>n+PROGRAM_COST[p],PROGRAM_COST.roads);
 const fund=needsRoad&&priorities.filter(x=>x!=='roads').length<adminSlots(people)&&civic.treasury>=budget;
 if(priorities.includes('roads')===fund)return proposals;
 const command={type:'set-programs',priorities:fund?[...priorities,'roads']:priorities.filter(x=>x!=='roads')};
 if(task)return proposals.map(x=>x===task?{...task,command}:x);
 return proposals.length<limit?[...proposals,{command,motive:'haul-access'}]:proposals;
}
