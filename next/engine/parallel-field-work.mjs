import {singleTickSupplyRules,demandOf,workersOf} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {readOreTrace,withOreTrace} from '../gameplay/ore-work-trace.mjs';
import {fieldUseCandidate,fieldUseSettled} from './rival-field-use.mjs';
import {orderWorkshopRuns} from './autonomous-tool-order.mjs';
const pop=t=>t.youth+t.adults+t.elders;
const good=b=>readOreTrace(b.ledger).length===b.towns.length&&readOreTrace(b.ledger).every(r=>r.mealUnmet===0)&&!b.ledger.deaths;
const close=(base,o,work,field)=>{
 const r=singleTickSupplyRules(work,o.meals,o.shifts,o.geographic,o.care,undefined,o.weatherFrom,o.headroom)
  .step(base,field?{type:'advance',harvestTown:field}:{type:'advance'},geo);
 return r.ok?r.state:null;
};
export function coordinatedFieldWork(base,opts,knownShop){
 const farmPlan=fieldUseCandidate(base,opts);
 if(!farmPlan)return;
 const farm=farmPlan.town,season=geo.season(base.turn),next=geo.season(base.turn+1);
 return withOreTrace(()=>{
  const action=close(base,opts,undefined,farm);
  if(!action||!good(action))return;
  for(const route of base.routes){
   if(route.good!=='tools'||route.load!=='tools-order'||route.to!==farm||route.from===farm||knownShop!==undefined&&route.from!==knownShop)continue;
   const t=base.towns.find(x=>x.id===route.from);
   if(!t||t.focus==='food'||t.stocks.ore<1||t.stocks.timber<1||workersOf(t)<2||t.health<75||
      t.stocks.food<demandOf(pop(t),season)+demandOf(pop(t),next))continue;
   const combined=close(base,opts,t.id,farm);
   if(!combined||!good(combined)||!fieldUseSettled(combined,farmPlan)||
      combined.routes.find(x=>x.id===route.id)?.lastShipped!==1||
      combined.ledger.produced.tools!==action.ledger.produced.tools+1||
      action.routes.some(r=>r.good==='food'&&r.lastShipped>combined.routes.find(x=>x.id===r.id)?.lastShipped))continue;
   return {shop:t.id,farmPlan};
  }
 });
}

export function earlyPhysicalDelivery(base,opts){
 return withOreTrace(()=>{
  for(const lane of base.routes){
   if(lane.load!=='tools-order')continue;
   const t=base.towns.find(x=>x.id===lane.from);
   if(!t||orderWorkshopRuns(base,t,lane)!==1)continue;
   const a=close(base,opts),b=close(base,opts,t.id);
   if(a&&b&&good(a)&&good(b)&&b.ledger.produced.tools>a.ledger.produced.tools&&
      b.routes.find(r=>r.id===lane.id)?.lastShipped===1&&
      !a.routes.some(r=>r.good==='food'&&r.lastShipped>b.routes.find(x=>x.id===r.id)?.lastShipped))return {shop:t.id};
  }
 });
}
