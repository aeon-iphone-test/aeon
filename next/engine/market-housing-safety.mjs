import {demandOf,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
const pop=t=>t.adults+t.youth+t.elders;
const lookup=(b,id)=>b.towns.find(t=>t.id===id);
/** A paid house needs physical food, even when instruments were bought from another realm. */
export function marketHousingIsProvisioned(base,town,opts){
 if(!opts||town.warnings.includes('hunger'))return false;
 // An independent farm may fund a house without an ore/tools road. A non-farm
 // must already receive enduring food from a real and currently active road.
 const inbound=base.routes.filter(r=>r.good==='food'&&r.to===town.id&&r.lastShipped>0);
 if(town.focus!=='food'&&!inbound.length)return false;
 const started=depthRules.step(base,{type:'build-tool-housing',town:town.id},geo);
 if(!started.ok)return false;
 const policy=singleTickSupplyRules(undefined,false,opts.shifts,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom);
 const touched=base.routes.filter(r=>r.good==='food');
 return withOreTrace(()=>{
  let before=base,after=started.state;const flows0={},flows1={};
  for(let i=0;i<12;i++){
   const a=policy.step(before,{type:'advance'},geo),b=policy.step(after,{type:'advance'},geo);
   if(!a.ok||!b.ok||readOreTrace(b.state.ledger).some(r=>r.mealUnmet>0)||b.state.ledger.deaths>0||
      b.state.towns.some(t=>t.health<lookup(a.state,t.id).health))return false;
   before=a.state;after=b.state;
   for(const r of touched){
    flows0[r.id]=(flows0[r.id]??0)+before.routes.find(x=>x.id===r.id).lastShipped;
    flows1[r.id]=(flows1[r.id]??0)+after.routes.find(x=>x.id===r.id).lastShipped;
   }
  }
  const end=lookup(after,town.id),season=geo.season(after.turn);
  return touched.every(r=>flows1[r.id]>=flows0[r.id])&&
   end.stocks.food>=demandOf(pop(end),season)+demandOf(pop(end),(season+1)%4);
 });
}
