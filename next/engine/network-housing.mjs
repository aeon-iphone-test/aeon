import {demandOf,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';

const pop=t=>t.adults+t.youth+t.elders;
export function housingWithRealDonor(base,town,opts){
 if(!opts||base.towns.length<3||town.focus!=='food'||town.health<75||town.warnings.includes('hunger'))return false;
 const donors=base.routes.filter(r=>r.good==='food'&&r.load==='food-buffer'&&r.to===town.id&&r.lastShipped>0)
  .map(r=>base.towns.find(t=>t.id===r.from)).filter(t=>t&&t.focus==='food'&&pop(t)>=8&&t.health>=80&&!t.warnings.includes('hunger')&&
   t.stocks.food>=2*demandOf(pop(t),geo.season(base.turn)));
 if(!donors.length)return false;
 const paid=depthRules.step(base,{type:'build-tool-housing',town:town.id},geo);
 if(!paid.ok)return false;
 // Deliberately no import or new program; do not rely on uncommitted funding.
 const policy=singleTickSupplyRules(undefined,false,opts.shifts,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom);
 const protectedRoads=base.routes.filter(r=>r.good==='food'&&r.from===town.id).map(r=>r.id);
 const flows=(b,totals)=>{for(const id of protectedRoads)totals[id]=(totals[id]??0)+(b.routes.find(r=>r.id===id)?.lastShipped??0);};
 let reference=base,proposed=paid.state,pre={},post={},delivered=0;
 for(let i=0;i<12;i++){
  const need=proposed.towns.reduce((n,t)=>n+demandOf(pop(t),geo.season(proposed.turn)),0);
  const a=policy.step(reference,{type:'advance'},geo),b=policy.step(proposed,{type:'advance'},geo);
  if(!a.ok||!b.ok||b.state.ledger.consumed.food!==need||b.state.ledger.deaths>0)return false;
  for(const t of b.state.towns){
   if(t.health<(a.state.towns.find(x=>x.id===t.id)?.health??0))return false;
  }
  reference=a.state;proposed=b.state;
  flows(reference,pre);flows(proposed,post);
  delivered+=proposed.routes.filter(r=>r.good==='food'&&r.to===town.id&&donors.some(t=>t.id===r.from)).reduce((n,r)=>n+r.lastShipped,0);
 }
 return delivered>0&&protectedRoads.every(id=>post[id]>=pre[id])&&donors.every(t=>{
  const final=proposed.towns.find(x=>x.id===t.id),season=geo.season(proposed.turn);
  return final.health>=t.health&&final.stocks.food>=demandOf(pop(final),season)+demandOf(pop(final),(season+1)%4);
 });
}
