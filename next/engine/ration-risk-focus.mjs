import {demandOf,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {legal} from '../gameplay/polity.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
const pop=t=>t.adults+t.youth+t.elders;
const by=(b,id)=>b.towns.find(t=>t.id===id);
const missing=x=>readOreTrace(x.ledger).reduce((n,t)=>n+t.mealUnmet,0);
export function keepLocalFood(world,id,q,limit,opts){
 const {base}=world.realms[id-1].state,season=geo.season(base.turn),next=geo.season(base.turn+1);
 const local=q.filter(x=>x.command.type==='set-focus');
 // Leave already useful emergency orders and funded settlement/road moves alone.
 if(q.some(x=>['found-expedition','open-route','build-tool-housing'].includes(x.command.type)))return q;
 if(!base.towns.some(t=>(t.focus==='materials'||local.some(x=>x.command.town===t.id&&x.command.focus==='materials'))&&
   t.stocks.food<demandOf(pop(t),season)+demandOf(pop(t),next)))return q;
 let staged=base;
 for(const row of local){
  const r=depthRules.step(staged,row.command,geo);if(r.ok)staged=r.state;
 }
 const rule=singleTickSupplyRules(undefined,opts.meals,true,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom);
 return withOreTrace(()=>{
  const before=rule.step(staged,{type:'advance'},geo);
  if(!before.ok||!missing(before.state))return q;
  let best;
  for(const t of staged.towns){
   if(t.focus==='food'||!pop(t)||t.stocks.food>=demandOf(pop(t),season))continue;
   const cmd={type:'set-focus',town:t.id,focus:'food'};
   if(legal(world,id,cmd)!==null)continue;
   const slot=q.findIndex(x=>x.command.town===t.id);
   if(slot>=0&&(q[slot].command.type!=='set-focus'||q[slot].command.focus==='food'))continue;
   const displaced=slot>=0?slot:q.length<limit?-1:q.findIndex(x=>x.command.type==='mark-claim');
   if(slot<0&&q.length>=limit&&displaced<0)continue;
   const changed=depthRules.step(staged,cmd,geo);
   if(!changed.ok)continue;
   const r=rule.step(changed.state,{type:'advance'},geo);
   const baseline=before.state;
   if(!r.ok||r.state.ledger.deaths>baseline.ledger.deaths||missing(r.state)>=missing(baseline)||
    r.state.towns.some(x=>x.health<by(baseline,x.id).health))continue;
   const score=missing(baseline)-missing(r.state);
   if(!best||score>best.score)best={score,displaced,cmd};
  }
  if(!best)return q;
  const entry={command:best.cmd,motive:'food-reserve'};
  return best.displaced<0?[...q,entry]:q.map((x,i)=>i===best.displaced?entry:x);
 });
}
