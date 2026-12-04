import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {activeCropPotential,demandOf,STORAGE_CAP,workersOf} from '../gameplay/depth.mjs';

import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';

const miss=(l)=>l?.warnings?.includes('hunger')??false;
const people=t=>t.adults+t.youth+t.elders;
const fail=reason=>Object.freeze({ok:false,reason});
const own=p=>p.snapshot().world.era.world.realms[0].state.base;
/** An explicit one-season player choice; not an automatic or standing order. */
export function guardedOreOrders(snapshot,request){
 const era=snapshot?.world?.era,base=era?.world?.realms?.[0]?.state.base;
 if(!base||!era.progress.technologies.includes('industrial-logistics'))return fail('Industrial Logistics is required.');
 if(!request||!Number.isSafeInteger(request.road)||request.turn!==base.turn)return fail('This ore circuit belongs to an earlier season.');
 const route=base.routes.find(x=>x.id===request.road&&x.good==='ore');
 const origin=route&&base.towns.find(t=>t.id===route.from),shop=route&&base.towns.find(t=>t.id===route.to);
 if(!origin||!shop||people(origin)===0||people(shop)===0||!['food','mine'].includes(origin.focus)||!['food','craft'].includes(shop.focus))
   return fail('Select a local ore road between an established mine and workshop. Other work assignments will not be replaced.');
 const now=geo.season(base.turn),next=geo.season(base.turn+1);
 const need=demandOf(people(origin),now)+demandOf(people(origin),next);
 const mine=origin.stocks.food>=need&&!miss(origin)&&origin.stocks.ore<=STORAGE_CAP-route.capacity&&workersOf(origin)>0&&activeCropPotential(base,geo,origin.tile,snapshot.chronicle?.weatherFrom).ore>0?'mine':'food';
 const craft=shop.stocks.food>=demandOf(people(shop),now)&&shop.stocks.ore>0&&shop.stocks.timber>0?'craft':'food';
 const commands=[];
 if(origin.focus!==mine)commands.push({type:'set-focus',town:origin.id,focus:mine});
 if(shop.focus!==craft)commands.push({type:'set-focus',town:shop.id,focus:craft});
 if(craft==='craft'&&!shop.guardMeals)commands.push({type:'set-workshop-meal-reserve',town:shop.id,enabled:true});
 return Object.freeze({ok:true,commands:Object.freeze(commands.map(Object.freeze)),nextFocus:Object.freeze({mine,workshop:craft})});
}

/** Stage and verify real canonical commands on a disposable restored port. Refusal cannot alter the live port. */
export function stageGuardedOreClose(resume,bytes,request){
 const stage=resume(bytes);
 const plan=guardedOreOrders(stage.snapshot(),request);
 if(!plan.ok)return plan;
 for(const command of plan.commands){
   const result=stage.submit(command);
   if(!result.ok)return fail(result.reason);
 }
 const guard=resume(bytes);
 const pair=withOreTrace(()=>{
   const baseline=guard.submit({type:'advance'});
   if(!baseline.ok)return fail(baseline.reason);
   const actual=stage.submit({type:'advance'});
   if(!actual.ok)return fail(actual.reason);
   const prior=own(guard), result=own(stage);
   const a=readOreTrace(prior.ledger),b=readOreTrace(result.ledger);
   if(a.length!==prior.towns.length||b.length!==result.towns.length||
      result.ledger.deaths>prior.ledger.deaths||
      b.some(x=>x.mealUnmet>(a.find(y=>y.town===x.town)?.mealUnmet??0)))
     return fail('This circuit would worsen the projected meal shortfall. Review Work before advancing.');
   return {ok:true};
 });
 if(!pair.ok)return pair;
 const base=own(stage),road=base.routes.find(r=>r.id===request.road);
 return Object.freeze({ok:true,port:stage,receipt:Object.freeze({turn:base.turn,ore:road?.lastShipped??0,
   tools:base.ledger.produced.tools,meals:base.ledger.consumed.food,choices:plan.nextFocus}),
   checkpoint:stage.checkpoint()});
}
