import {activeCropPotential,demandOf,depthRules,FARM_PER_WORKER,singleTickSupplyRules,workersOf} from '../gameplay/depth.mjs';
import {TOOL_HOUSING} from '../depth-contracts.mjs';
import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {legal} from '../gameplay/polity.mjs';
import {fieldUseCandidate,fieldUseSettled} from './rival-field-use.mjs';
import {housingWithRealDonor} from './network-housing.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {withSpareFreight} from '../gameplay/spare-freight.mjs';
import {withIndustrialOrder} from '../gameplay/industrial-order-scope.mjs';

const pop=t=>t.adults+t.youth+t.elders;
const t=(b,id)=>b.towns.find(x=>x.id===id);
const get=(b,id)=>b.routes.find(r=>r.id===id);
const fed=b=>b&&readOreTrace(b.ledger).length===b.towns.length&&readOreTrace(b.ledger).every(t=>!t.mealUnmet)&&b.ledger.deaths===0;
const covers=(a,b)=>a&&b&&a.routes.every(r=>r.good!=='food'||(get(b,r.id)?.lastShipped??0)>=r.lastShipped);
const close=(base,o,shop,paired=false,field)=>{
 const a=singleTickSupplyRules(shop,o.meals,true,o.geographic,o.care,paired?shop:undefined,o.weatherFrom,o.headroom)
  .step(base,field?{type:'advance',harvestTown:field}:{type:'advance'},geo);
 return a.ok?a.state:null;
};
function productiveFieldPayment(base,route,o){
 const capital=t(base,route.from),site=t(base,route.to);
 if(!site||!capital||site.housing!==TOOL_HOUSING.max||site.stocks.tools!==0||capital.stocks.ore<1||capital.stocks.timber<3||
  site.focus!=='food'||!base.routes.some(q=>q.good==='food'&&q.from===site.id))return;
 const plan={road:route.id,to:site.id,seed:base.world.seed,turn:base.turn,shop:capital.id};
 const future=withIndustrialOrder(plan,()=>close(base,o,capital.id,true));
 if(!fed(future)||get(future,route.id)?.lastShipped!==2)return;
 // Open and consume an actual paid order; both surplus work and shipment matter.
 let held=future;
 for(let k=0;k<4;k++){
  const use=fieldUseCandidate(held,o);
  if(use?.town===site.id){
   const served=close(held,o,undefined,false,site.id);
   if(fed(served)&&fieldUseSettled(served,use))return plan;
  }
  held=close(held,o);if(!fed(held))break;
 }
}

export function plannedHousingReplenishment(base,paidTown,o){
 return withOreTrace(()=>{
  const route=base.routes.find(x=>x.load==='tools-order'&&x.to===paidTown);
  return route?productiveFieldPayment(base,route,o):undefined;
 });
}

export function quoteReservedMine(world,id,queue,limit,o){
 const {base,civic}=world.realms[id-1].state;
 if(base.towns.length<4||base.towns.some(x=>x.warnings.includes('hunger'))||queue.some(x=>
   !['set-programs','mark-claim'].includes(x.command.type)))return;
 const old=queue.filter(x=>x.command.type==='set-programs');
 if(old.length>1||limit<3)return;
 const policies=old[0]?.command.priorities??civic.priorities,budget=[...new Set([...policies,'roads'])];
 if(budget.length>adminSlots(base.towns.reduce((n,x)=>n+pop(x),0))||
    civic.treasury<budget.reduce((n,k)=>n+PROGRAM_COST[k],0))return;
 return withOreTrace(()=>{
  const current=close(base,o);
  if(!fed(current))return;
  for(const route of base.routes){
   if(route.load!=='tools-order')continue;
   const sink=t(base,route.to),shop=t(base,route.from);
   if(!sink||!shop||sink.housing+TOOL_HOUSING.beds!==TOOL_HOUSING.max||sink.stocks.tools!==1||shop.stocks.ore>1||
      shop.stocks.timber<4||sink.focus!=='food')continue;
   const season=geo.season(base.turn);
   for(const mine of base.towns){
    if([shop.id,sink.id].includes(mine.id)||mine.focus!=='food'||mine.stocks.ore!==0||
     !base.routes.some(r=>r.good==='food'&&r.from===mine.id&&r.to===sink.id&&r.lastShipped>0))continue;
    const crop=activeCropPotential(base,geo,mine.tile,o.weatherFrom);
    if(crop.ore<2||workersOf(mine)-Math.ceil(crop.food/FARM_PER_WORKER)<2)continue;
    const ore={type:'open-route',from:mine.id,to:shop.id,good:'ore',funding:'joint'};
    if(legal(world,id,ore)!==null)continue;
    const started=depthRules.step(base,ore,geo);if(!started.ok)continue;
    const edge=started.state.routes.at(-1);
    if(edge.capacity<2)continue;
    const donors=base.towns.filter(x=>![mine.id,sink.id,shop.id].includes(x.id)&&x.focus==='food'&&
     x.stocks.food>=3*demandOf(pop(x),season));
    for(const donor of donors){
     const food={type:'open-route',from:donor.id,to:mine.id,good:'food',load:'food-buffer',funding:'joint'};
     if(legal(world,id,food)!==null)continue;
     const ready=depthRules.step(started.state,food,geo);if(!ready.ok)continue;
     const support=ready.state.routes.at(-1);
     const opt={from:mine.id,to:shop.id,units:2,mine:2,road:edge.id,direct:true,
        backupFrom:donor.id,backupRoad:support.id,season:base.turn+1,seed:base.world.seed};
     const first=withSpareFreight(opt,()=>close(ready.state,o));
     if(!fed(first)||!covers(current,first)||opt.mined!==2||get(first,edge.id)?.lastShipped!==2||get(first,support.id)?.lastShipped<1)continue;
     const second=close(first,o,shop.id);
     if(!fed(second)||get(second,route.id)?.lastShipped!==1)continue;
     const target=t(second,sink.id);
     if(!housingWithRealDonor(second,target,o))continue;
     const paid=depthRules.step(second,{type:'build-tool-housing',town:target.id},geo);
     if(!paid.ok||!productiveFieldPayment(paid.state,route,o))continue;
     return {plan:opt,queue:[{command:ore,motive:'haul-access'},{command:food,motive:'food-reserve'},
       {command:{type:'set-programs',priorities:budget},motive:'haul-access'}]};
    }
   }
  }
 });
}

export function reserveHousingFieldBudget(world,id,q,limit,o){
 const house=q.find(x=>x.command.type==='build-tool-housing');
 if(!house)return q;
 const {base,civic}=world.realms[id-1].state;
 const action=depthRules.step(base,house.command,geo);
 if(!action.ok||!plannedHousingReplenishment(action.state,house.command.town,o))return q;
 const i=q.findIndex(x=>x.command.type==='set-programs');
 if(q.filter(x=>x.command.type==='set-programs').length>1)return q;
 const p=i<0?civic.priorities:q[i].command.priorities;
 if(p.includes('roads')||p.length>=adminSlots(base.towns.reduce((n,t)=>n+pop(t),0))||
    civic.treasury<p.reduce((n,k)=>n+PROGRAM_COST[k],PROGRAM_COST.roads))return q;
 const request={command:{type:'set-programs',priorities:[...p,'roads']},motive:'haul-access'};
 if(i>=0)return q.map((x,j)=>j===i?request:x);
 const mark=q.findIndex(x=>x.command.type==='mark-claim');
 return q.length<limit?[...q,request]:mark>=0?q.map((x,j)=>j===mark?request:x):q;
}
