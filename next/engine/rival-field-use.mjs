import {singleTickSupplyRules} from '../gameplay/depth.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {housingFoodPlan} from './provisioned-housing.mjs';
import {depthGeography as geo} from './depth.mjs';
const residents=t=>t.adults+t.elders+t.youth;
export function fieldUseCandidate(base,opts){
 const orders=base.routes.filter(r=>r.load==='tools-order');
 if(!orders.length)return;
 // A single existing physical recipient and lane; a second (spare) tool is
 // required, and a fundable housing project retains priority over the farm.
 for(const town of base.towns){
  if(town.focus!=='food'||residents(town)<=0||town.stocks.tools<2||
    !orders.some(r=>r.to===town.id)||housingFoodPlan(base,town)?.ok)continue;
  const roads=base.routes.filter(r=>r.good==='food'&&r.from===town.id&&r.to!==town.id);
  if(!roads.length)continue;
  const policy=singleTickSupplyRules(undefined,opts.meals,opts.shifts,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom);
  const plan=withOreTrace(()=>{
   const ordinary=policy.step(base,{type:'advance'},geo), work=policy.step(base,{type:'advance',harvestTown:town.id},geo);
   if(!ordinary.ok||!work.ok)return;
   const a=ordinary.state,b=work.state;
   if(b.ledger.consumed.tools!==a.ledger.consumed.tools+1||a.ledger.deaths!==b.ledger.deaths)return;
   const unmet=x=>readOreTrace(x.ledger).map(y=>[y.town,y.mealUnmet]);
   if(JSON.stringify(unmet(a))!==JSON.stringify(unmet(b)))return;
   const before=new Map(a.routes.map(r=>[r.id,r.lastShipped]));
   if(b.routes.some(r=>r.good==='food'&&r.lastShipped<(before.get(r.id)??0)))return;
   const get=(state,id)=>state.routes.find(r=>r.id===id)?.lastShipped??0;
   for(const r of roads){
    const normal=get(a,r.id),actual=get(b,r.id);
    if(actual>normal)return {town:town.id,route:r.id,actual,normal,toolConsumption:b.ledger.consumed.tools};
   }
  });
  if(plan)return plan;
 }
}
export function fieldUseSettled(base,plan){
 return base.ledger.consumed.tools===plan.toolConsumption&&base.routes.find(r=>r.id===plan.route)?.lastShipped===plan.actual&&plan.actual>plan.normal;
}
