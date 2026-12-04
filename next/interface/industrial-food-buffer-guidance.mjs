// Scoped to the Industrial preview. No order is placed; the route builder remains authoritative.
import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {demandOf,depthRules,foodReserveTarget} from '../gameplay/depth.mjs';
import {campaignFoodRoad} from '../engine/campaign-road-guidance.mjs';

const population=t=>t.adults+t.youth+t.elders;
export function industrialFoodBuffer(view){
 const era=view?.world?.era,base=era?.world?.realms[0]?.state.base,chronicle=view?.chronicle;
 if(!base||!era.progress.technologies.includes('industrial-logistics')||!chronicle?.expeditions||
   chronicle.mandate?.stage==='finished'||chronicle.mandateCanFinish||chronicle.rows.at(-1)?.turn!==base.turn)return null;
 const now=geo.season(base.turn),next=geo.season(base.turn+1);
 const eligible=base.towns.filter(t=>t.focus==='food'&&t.health>=60&&population(t)>0&&
   !base.routes.some(r=>r.to===t.id&&r.good==='food'))
   .map(t=>({t,missing:foodReserveTarget(population(t),now,next)-t.stocks.food}))
   .filter(entry=>entry.missing>0).sort((a,b)=>b.missing-a.missing||a.t.id-b.t.id);
 for(const {t,missing} of eligible){
   const quote=campaignFoodRoad(base,t.id);
   const donor=quote&&base.towns.find(t=>t.id===quote.from);
   if(!donor||donor.focus!=='food'||donor.health<60||
      base.routes.some(r=>r.from===donor.id&&r.good==='food'))continue;
   const reserve=demandOf(population(donor),now)+demandOf(population(donor),next);
   if(donor.stocks.food<=reserve)continue;
   const order={type:'open-route',from:quote.from,to:quote.to,good:'food',load:'food-buffer',funding:'joint'};
   const trial=depthRules.step(base,order,geo);
   if(!trial.ok)continue;
   const road=trial.state.routes.at(-1);
   if(!road||road.capacity!==quote.capacity||road.cost!==quote.cost)continue;
   const timber=quote.toTimber?`${quote.fromName} can pay ${quote.fromTimber} timber and ${quote.toName} ${quote.toTimber}.`:
     `${quote.fromName} can pay ${quote.cost} timber.`;
   return {step:'industrial-food-buffer',tone:'info',label:`${quote.toName}: build a food reserve`,
     detail:`${quote.toName} has ${t.stocks.food} food and is ${missing} below its two-season reserve target before production. ${timber} From ${quote.fromName}, open a Food route and select Stock two seasons instead of one. Delivery depends on surplus.`,
     actionLabel:`Routes (${quote.fromName}) → Map`,action:{kind:'town',tileId:quote.tile,tab:'routes'}};
 }
 return null;
}
