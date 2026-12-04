import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {demandOf,depthRules,potentials,ROUTE_TIMBER_CAP,workersOf} from '../gameplay/depth.mjs';
const heads=t=>t.adults+t.youth+t.elders;
export function describeWorkshopRecovery(snapshot,townId){
 const era=snapshot?.world?.era;
 if(!era?.progress.technologies.includes('industrial-logistics'))return null;
 const base=era.world.realms.find(r=>r.id===1)?.state.base;
 const workshop=base?.towns.find(t=>t.id===townId);
 if(!workshop||!heads(workshop)||!workersOf(workshop)||!workshop.guardMeals||
  !base.routes.some(r=>r.to===townId&&r.good==='timber'&&r.load==='workshop-stock')||
  base.routes.some(r=>r.to===townId&&r.good==='ore'))return null;
 const season=geo.season(base.turn),future=geo.season(base.turn+1);
 const candidates=[];
 for(const mine of base.towns){
  if(mine.id===townId||!heads(mine)||!workersOf(mine)||mine.health<60||mine.warnings.includes('hunger')||
    base.routes.some(r=>r.from===mine.id&&r.to===townId)||base.routes.some(r=>r.from===mine.id&&r.good==='food'))continue;
  const ground=potentials(base.world,geo,mine.tile,season),path=geo.route(base.world,mine.tile,workshop.tile);
  if(!path||path.capacity<1||path.cost>ROUTE_TIMBER_CAP||ground.ore===0)continue;
  const remaining=Math.max(0,path.cost-mine.stocks.timber-workshop.stocks.timber);
  if(remaining){
   const reserve=demandOf(heads(mine),season)+demandOf(heads(mine),future);
   if(mine.stocks.food<reserve||ground.timber===0)continue;
  }else if(!depthRules.step(base,{type:'open-route',from:mine.id,to:townId,good:'ore',funding:'joint'},geo).ok)continue;
  candidates.push({name:mine.name,cost:path.cost,remaining,id:mine.id});
 }
 const candidate=candidates.sort((a,b)=>a.remaining-b.remaining||a.cost-b.cost||a.id-b.id)[0];
 if(!candidate)return null;
 const {name,cost,remaining}=candidate;
 return remaining
  ? 'No ore road reaches this workshop. '+name+' could supply it. The road costs '+cost+' timber; both towns together need '+remaining+' more. A Materials shift at '+name+' can gather timber while its meals are covered.'
  : 'No ore road reaches this workshop. '+name+' can open one for '+cost+' timber using both towns’ stocks. No road opens until you order it.';
}
