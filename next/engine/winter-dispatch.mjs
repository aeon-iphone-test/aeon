import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {demandOf,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {legal} from '../gameplay/polity.mjs';
import {readOreTrace,withOreTrace} from '../gameplay/ore-work-trace.mjs';

const pop=t=>t.adults+t.youth+t.elders;
const setPriority=(proposals,command,limit)=>{
 const idx=proposals.findIndex(x=>x.command.type==='set-programs');
 if(idx>=0)return proposals.flatMap((x,i)=>i===idx?[{...x,command}]:x.command.type==='set-programs'?[]:[x]);
 return proposals.length<limit?[...proposals,{command,motive:'food-reserve'}]:null;
};
const attachRoad=(q,command,limit)=>{
 if(q.length<limit)return [...q,{command,motive:'food-reserve'}];
 const idx=q.findIndex(x=>x.command.type==='mark-claim');
 return idx<0?null:q.map((x,i)=>i===idx?{command,motive:'food-reserve'}:x);
};

export function protectWinterDispatch(world,rival,q,limit,options){
 const r=world.realms.find(x=>x.id===rival.id),{base,civic}=r.state;
 if(base.towns.length<3||!rival.progress.technologies.includes('granaries'))return q;
 const season=geo.season(base.turn),next=geo.season(base.turn+1),people=base.towns.reduce((n,t)=>n+pop(t),0);
 if(season!==3&&next!==3)return q;
 if(q.some(x=>x.command.type==='found-expedition'))return q;
 const ordinary=q.findLast(x=>x.command.type==='set-programs')?.command.priorities??civic.priorities;
 const programIds=[...new Set([...ordinary,...civic.priorities.filter(p=>p!=='roads'),'granary'])];
 if(programIds.length>adminSlots(people)||civic.treasury<programIds.reduce((n,p)=>n+PROGRAM_COST[p],0))return q;
 const fundedNow=civic.report.funded.includes('granary')&&ordinary.includes('granary');
 const close=(s,early)=>withOreTrace(()=>{
  const needed=s.towns.reduce((n,t)=>n+demandOf(pop(t),geo.season(s.turn)),0);
  const p=singleTickSupplyRules(undefined,early,options.shifts,options.geographic,options.care,undefined,options.weatherFrom,options.headroom);
  const a=p.step(s,{type:'advance'},geo);
  return a.ok?{state:a.state,needed,missed:readOreTrace(a.state.ledger).filter(t=>t.mealUnmet>0).map(t=>t.town)}:null;
 });
 const projecting=season!==3;
 const first=projecting?close(base,fundedNow):null;
 const natural=first?.state??base, baseline=close(natural,fundedNow);
 if(!baseline?.missed.length||projecting&&!first)return q;
 const unchanged=programIds.length===ordinary.length&&programIds.every((p,i)=>p===ordinary[i]);
 const provision=unchanged?q:setPriority(q,{type:'set-programs',priorities:programIds},limit);
 if(!provision)return q;
 if(projecting){
  const existing=close(natural,true);
  if(existing&&!existing.missed.length&&existing.state.ledger.deaths<=baseline.state.ledger.deaths)return provision;
 }
 const candidates=[];
 for(const id of baseline.missed)for(const from of natural.towns){
  const to=natural.towns.find(t=>t.id===id);
  if(!to||!pop(to)||!pop(from)||from.id===id||from.health<65||from.warnings.includes('hunger')||
    from.stocks.food<2*demandOf(pop(from),geo.season(natural.turn))+1||
    natural.routes.some(x=>x.from===from.id&&x.to===id))continue;
  const route={type:'open-route',from:from.id,to:id,good:'food',load:'food-buffer',funding:'joint'};
  if(legal(world,rival.id,route)!==null)continue;
  const paid=depthRules.step(natural,route,geo);
  if(!paid.ok)continue;
  const supplied=close(paid.state,true);
  if(!supplied||supplied.missed.length||supplied.state.ledger.deaths>baseline.state.ledger.deaths||
    !supplied.state.routes.find(x=>x.from===from.id&&x.to===id&&x.lastShipped>0))continue;
  const newRoad=paid.state.routes.at(-1);
  candidates.push({route,newRoad});
 }
 candidates.sort((a,b)=>a.newRoad.cost-b.newRoad.cost||a.newRoad.to-b.newRoad.to||a.newRoad.from-b.newRoad.from);
 if(!candidates.length)return q;
 if(projecting)return provision;
 // Funding tonight does not enable early dispatch tonight.
 if(!civic.report.funded.includes('granary'))return provision;
 return attachRoad(provision,candidates[0].route,limit)??provision;
}
