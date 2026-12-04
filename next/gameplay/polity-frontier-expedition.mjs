/** Bounded proof of real provisioning for a nearby continuation settlement. */
                                                                      
import {demandOf,STORAGE_CAP} from './depth.mjs';
export const EXPEDITION_COHORT=Object.freeze({youth:1,adults:3,elders:0});
export const EXPEDITION_CARGO=Object.freeze({food:10,timber:4,ore:0,tools:0});
const WORKSHOP_CARGO=Object.freeze({food:6,timber:4,ore:2,tools:0});
export const MAX_EXPEDITION_COST=12;
const population=(t     )=>t.youth+t.adults+t.elders;
export function planFrontierExpedition(base           ,geo          ,sponsorId       ,tile       ,mode            ){
 const cargo=mode==='workshop'?WORKSHOP_CARGO:EXPEDITION_CARGO;
 const origin=base.towns.find(t=>t.id===sponsorId),site=geo.tile(base.world,tile);
 if(!origin||!site||site.terrain==='water'||origin.tile===tile||origin.health<60)return null;
 const route=geo.route(base.world,origin.tile,tile);
 if(!route||route.cost<1||route.cost>MAX_EXPEDITION_COST||route.capacity<1)return null;
 const travelFood=Math.ceil(route.cost/4);
 const nextPopulation=population(origin)-EXPEDITION_COHORT.youth-EXPEDITION_COHORT.adults;
 const floor=demandOf(nextPopulation,geo.season(base.turn));
 if(origin.youth<EXPEDITION_COHORT.youth||origin.adults-EXPEDITION_COHORT.adults<2||
    origin.stocks.food-cargo.food-travelFood<floor||origin.stocks.timber<cargo.timber||origin.stocks.ore<cargo.ore)return null;
 return Object.freeze({sponsorId,tile,travelFood,routeCost:route.cost,rations:floor,crew:EXPEDITION_COHORT,cargo});
}

/** A shared sponsor finder: local travel first, then larger safe food margin, then stable town ID. */
export function suggestFrontierSponsor(base           ,geo          ,tile       ,mode            ){
 const choices=base.towns.flatMap(t=>{
  const plan=planFrontierExpedition(base,geo,t.id,tile,mode);
  return plan?[{plan,spare:t.stocks.food-plan.cargo.food-plan.travelFood-plan.rations}]:[];
 });
 choices.sort((a,b)=>a.plan.routeCost-b.plan.routeCost||b.spare-a.spare||a.plan.sponsorId-b.plan.sponsorId);
 return choices[0]?.plan??null;
}


/** Read-only clue for one reachable sponsor; it never relaxes the real expedition command. */
export function expeditionShortfall(base           ,geo          ,tile       ,mode            ){
 const site=geo.tile(base.world,tile),cargo=mode==='workshop'?WORKSHOP_CARGO:EXPEDITION_CARGO;
 if(!site||site.terrain==='water')return null;
 const list=base.towns.flatMap(t=>{
   if(t.tile===tile||population(t)<1)return [];
   const route=geo.route(base.world,t.tile,tile);
   if(!route||route.cost<1||route.cost>MAX_EXPEDITION_COST||route.capacity<1)return [];
   const crew=t.youth<EXPEDITION_COHORT.youth||t.adults-EXPEDITION_COHORT.adults<2;
   const health=t.health<60,travelFood=Math.ceil(route.cost/4);
   const remains=Math.max(0,population(t)-EXPEDITION_COHORT.youth-EXPEDITION_COHORT.adults);
   const food=Math.max(0,cargo.food+travelFood+demandOf(remains,geo.season(base.turn))-t.stocks.food);
   const timber=Math.max(0,cargo.timber-t.stocks.timber),ore=Math.max(0,cargo.ore-t.stocks.ore);
   const limits=Number(crew)+Number(health)+Number(food>0)+Number(timber>0)+Number(ore>0);
   return [{town:t.id,name:t.name,cost:route.cost,crew,health,food,timber,ore,limits}];
 }).sort((a,b)=>a.limits-b.limits||a.cost-b.cost||a.town-b.town);
 const best=list[0];
 return best&&best.limits>0?Object.freeze(best):null;
}
export function describeExpeditionShortfall(help                                       ){
 if(!help)return null;
 const missing=[
  help.crew?'enough adults and youth to send a crew and keep workers home':null,
  help.health?'health 60 or higher':null,
  help.food&&!help.crew?help.food+' more food (cargo, travel and meals at home)':null,
  help.timber?help.timber+' more timber':null,
  help.ore?help.ore+' more ore':null,
 ].filter(Boolean);
 return 'Possible sponsor '+help.name+' still needs '+missing.join('; ')+'.';
}

/** Exact destination space required by the already-defined standard resettlement cargo. */
export function resettlementSpace(base           ,townId       ){
 const town=base.towns.find(t=>t.id===townId);
 if(!town||population(town)!==0||town.housing<4)return null;
 return Object.freeze({food:Math.max(0,town.stocks.food+EXPEDITION_CARGO.food-STORAGE_CAP),
  timber:Math.max(0,town.stocks.timber+EXPEDITION_CARGO.timber-STORAGE_CAP)});
}

/** Reoccupy an owned, empty town without replacing its identity, buildings or stores. */
export function planResettlement(base           ,geo          ,townId       ,sponsorId       ){
 const target=base.towns.find(t=>t.id===townId);
 const origin=base.towns.find(t=>t.id===sponsorId);
 if(!target||!origin||population(target)!==0||target.housing<4)return null;
 const plan=planFrontierExpedition(base,geo,sponsorId,target.tile);
 if(!plan||target.stocks.food+plan.cargo.food>STORAGE_CAP||
    target.stocks.timber+plan.cargo.timber>STORAGE_CAP)return null;
 return Object.freeze({...plan,town:target.id,health:origin.health});
}

export function suggestResettlement(base           ,geo          ,townId       ){
 return base.towns.flatMap(t=>{const plan=planResettlement(base,geo,townId,t.id);return plan?[plan]:[];})
  .sort((a,b)=>a.routeCost-b.routeCost||a.sponsorId-b.sponsorId)[0]??null;
}
