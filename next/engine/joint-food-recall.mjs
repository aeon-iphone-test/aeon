import {demandOf,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {legal} from '../gameplay/polity.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';

const pop=t=>t.adults+t.youth+t.elders;
const local=(q,id)=>q.find(x=>x.command.town===id);
const risk=(t,season,next)=>t.stocks.food<demandOf(pop(t),season)+demandOf(pop(t),next);
export function jointFoodRecall(world,id,queue,limit,opts){
 const {base}=world.realms[id-1].state,season=geo.season(base.turn),next=geo.season(base.turn+1);
 if(base.towns.length<3||base.routes.some(r=>r.load==='tools-order')||queue.some(x=>['found-expedition','open-route','build-tool-housing'].includes(x.command.type)))return queue;
 const mayRecall=base.towns.filter(t=>t.focus==='materials'&&risk(t,season,next)&&!local(queue,t.id)&&
  legal(world,id,{type:'set-focus',town:t.id,focus:'food'})===null);
 if(mayRecall.length<2)return queue;
 let staged=base;
 for(const {command} of queue.filter(p=>p.command.type==='set-focus')){
  const r=depthRules.step(staged,command,geo);if(r.ok)staged=r.state;
 }
 const disposable=queue.flatMap((x,i)=>x.command.type==='mark-claim'?[i]:[]);
 if(limit-queue.length+disposable.length<2)return queue;
 const close=singleTickSupplyRules(undefined,opts.meals,true,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom);
 const simulate=s=>withOreTrace(()=>{
  const outcomes=[];let deaths=0,missed=0;
  for(let i=0;i<2;i++){
   const r=close.step(s,{type:'advance'},geo);
   if(!r.ok)return;
   const x=readOreTrace(r.state.ledger).map(z=>[z.town,z.mealUnmet]);
   missed+=x.reduce((n,z)=>n+z[1],0);deaths+=r.state.ledger.deaths;
   outcomes.push(x);s=r.state;
  }
  return {outcomes,deaths,missed};
 });
 const before=simulate(staged);
 if(!before||!before.missed)return queue;
 // Two real discretionary actions must jointly solve a forecast that neither can solve alone.
 const cmds=mayRecall.map(t=>({type:'set-focus',town:t.id,focus:'food'}));
 const candidate=cmds.map(cmd=>{
  const r=depthRules.step(staged,cmd,geo),end=r.ok?simulate(r.state):null;
  return {cmd,state:r.ok?r.state:undefined,result:end};
 }).filter(x=>x.result);
 if(candidate.some(x=>!x.result.missed))return queue;
 for(let i=0;i<candidate.length;i++)for(let j=i+1;j<candidate.length;j++){
  const second=depthRules.step(candidate[i].state,candidate[j].cmd,geo);
  const after=second.ok?simulate(second.state):null;
  if(!after||after.missed||after.deaths>before.deaths)continue;
  const planned=[candidate[i].cmd,candidate[j].cmd].map(command=>({command,motive:'food-reserve'}));
  const existing=queue.slice();
  for(const p of planned)if(existing.length<limit)existing.push(p);else existing[disposable.shift()]=p;
  return existing;
 }
 return queue;
}
