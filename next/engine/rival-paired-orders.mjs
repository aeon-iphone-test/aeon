import {depthGeography as geo} from './depth.mjs';
import {singleTickSupplyRules,depthRules} from '../gameplay/depth.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {housingProjectSiteProblem} from './tool-housing-projects.mjs';
const trace=b=>readOreTrace(b.ledger).map(x=>[x.town,x.mealUnmet]);
export function pairedOrderWouldPay(base,town,opts){
 const candidates=base.routes.filter(route=>{
  if(route.from!==town||route.load!=='tools-order')return false;
  const sink=base.towns.find(t=>t.id===route.to);
  return housingProjectSiteProblem(sink)===null&&sink.stocks.tools===0;
 });
 if(!candidates.length)return false;
 const [x,y]=withOreTrace(()=>{
  const run=paired=>singleTickSupplyRules(town,opts.meals,true,opts.geographic,opts.care,paired?town:undefined,opts.weatherFrom,opts.headroom)
   .step(base,{type:'advance'},geo);
  const old=run(false),candidate=run(true);
  if(!old.ok||!candidate.ok)return [null,null];
  return [old,candidate].map(r=>({state:r.state,food:trace(r.state)}));
 });
 if(!x||!y||y.state.ledger.produced.tools<=x.state.ledger.produced.tools||y.state.ledger.deaths!==x.state.ledger.deaths||
   JSON.stringify(y.food)!==JSON.stringify(x.food))return false;
 return candidates.some(route=>y.state.routes.find(r=>r.id===route.id)?.lastShipped===2&&
  depthRules.step(y.state,{type:'build-tool-housing',town:route.to},geo).ok&&
  !depthRules.step(x.state,{type:'build-tool-housing',town:route.to},geo).ok);
}
