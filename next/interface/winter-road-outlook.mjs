import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {activeCropPotential,demandOf,depthRules,FARM_PER_WORKER,workersOf} from '../gameplay/depth.mjs';
const pop=t=>t.adults+t.youth+t.elders;

// A planning hint from actual stores, local production ceiling and a committed idle-road report.
// The scratch close/open below only quotes costs; the player still decides and executes both actions.
export function suggestWinterFoodLink(view){
 const era=view?.world?.era,home=era?.world.realms[0]?.state,base=home?.base,chronicle=view?.chronicle;
 if(!base||era.progress.objective!=='achieved'||!chronicle||chronicle.mandate?.stage==='finished'||chronicle.mandateCanFinish||
    chronicle.rows.at(-1)?.turn!==base.turn)return null;
 const now=geo.season(base.turn), next=geo.season(base.turn+1);
 const meal=(t,season)=>demandOf(pop(t),season);
 const farm=(t,turn)=>Math.min(workersOf(t)*FARM_PER_WORKER,activeCropPotential({...base,turn},geo,t.tile,chronicle.weatherFrom).food);
 const rooms=[];
 for(const old of base.routes){
  if(old.good!=='tools'||old.lastShipped!==0||
     !home.civic.report.deliveries.some(r=>r.route===old.id&&r.units===0&&r.signal==='idle'))continue;
  const a=base.towns.find(t=>t.id===old.from),b=base.towns.find(t=>t.id===old.to);
  if(!a||!b||pop(a)<=0||pop(b)<=0||a.health<60||b.health<60||a.focus!=='food'||b.focus!=='food'||
      base.routes.some(r=>r.to===b.id&&r.good==='food'))continue;
  const sourceReserve=meal(a,now)+meal(a,next);
  if(a.stocks.food<=sourceReserve)continue;
  const endOfNow=Math.max(0,b.stocks.food+farm(b,base.turn)-meal(b,now));
  const short=Math.max(0,meal(b,now)-b.stocks.food-farm(b,base.turn),
    meal(b,next)-endOfNow-farm(b,base.turn+1));
  if(short<1)continue;
  const close=depthRules.step(base,{type:'close-route',route:old.id},geo);
  if(!close.ok)continue;
  const build=depthRules.step(close.state,{type:'open-route',from:a.id,to:b.id,good:'food',funding:'joint',load:'food-buffer'},geo);
  if(!build.ok)continue;
  const route=build.state.routes.at(-1);
  rooms.push({a,b,old,short,sourceReserve,route});
 }
 const q=rooms.sort((a,b)=>b.short-a.short||a.route.cost-b.route.cost||a.old.id-b.old.id)[0];
 if(!q)return null;
 const {a,b,old,short,sourceReserve,route}=q;
 return {step:'winter-food-link',tone:'warn',label:b.name+': protect the next two meals',
  detail:'At current population, full farm output still leaves '+short+' meals uncovered in one of the next two seasons if nothing else changes, before trade. '+a.name+
    ' has '+a.stocks.food+' food for '+sourceReserve+' meals over those seasons. The tools road shipped nothing last season. Manually closing it and opening a two-season Food road costs '+
    route.cost+' timber together, with capacity '+route.capacity+'; delivery is not guaranteed.',
  actionLabel:'Inspect the idle tools road',action:{kind:'route',routeId:old.id}};
}
