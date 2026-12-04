import {demandOf,workersOf,potentials,FARM_PER_WORKER} from '../gameplay/depth.mjs';
import {TOOL_HOUSING} from '../depth-contracts.mjs';
import {depthGeography as geo} from './depth.mjs';
const residents=t=>t.adults+t.elders+t.youth;
const farm=(base,t,s)=>t.focus==='food'?Math.min(workersOf(t)*FARM_PER_WORKER,potentials(base.world,geo,t.tile,s).food):0;

// Only for automated builds on the paid industrial route. Run one deterministic
// yield cycle with current workers and the additional funded beds full; no
// promises of imported food or a new workforce. Prior reserves buffer winter
// but a growth plan may not depend on spending them down every year.
export function housingFoodPlan(base,town){
 const inbound=base.routes.some(r=>r.to===town?.id&&r.good==='tools'&&r.load==='tools-order');
 if(!inbound)return null;
 if(!residents(town)||town.focus!=='food'||town.warnings.includes('hunger'))return {ok:false,reason:'local rations'};
 const consuming=town.housing+TOOL_HOUSING.beds;
 let stock=town.stocks.food,annual=0;
 const rows=[];
 const dependencies=base.routes.filter(r=>r.from===town.id&&r.good==='food').map(r=>({route:r,target:base.towns.find(t=>t.id===r.to)}))
  .filter(({target})=>target&&residents(target)>0);
 for(let i=0;i<4;i++){
  const season=geo.season(base.turn+i);
  const produced=farm(base,town,season),meals=demandOf(consuming,season);
  let committed=0;
  const deliveries=[];
  for(const {route,target} of dependencies){
   // An actual dispatched delivery is a floor. A sole route to a neighboring
   // town with insufficient production still matters after a zero-shipment close.
   const sole=!base.routes.some(other=>other.good==='food'&&other.to===target.id&&other.id!==route.id&&other.lastShipped>0);
   const deficit=sole?Math.max(0,demandOf(residents(target),season)-farm(base,target,season)):0;
   const carried=Math.max(route.lastShipped,deficit);
   if(carried>route.capacity)return {ok:false,reason:'dependent road capacity'};
   deliveries.push([route.id,carried]);committed+=carried;
  }
  const net=produced-meals-committed;annual+=net;stock+=net;
  rows.push({season,produced,meals,committed,stock,deliveries});
 }
 const ok=annual>=0&&rows.every(row=>row.stock>=0);
 return {ok,rows,annual,reason:ok?null:'recurring food shortfall'};
}
