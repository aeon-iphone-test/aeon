                                                            
import {demandOf,depthRules,foodReserveTarget,MAX_ROUTES,STORAGE_CAP} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';

const people=(t     )=>t.adults+t.youth+t.elders;
const SEARCH_MAX=6;

/** Quote a first food road from observed stocks only; never simulate, spend or promise a delivery. */
export function campaignFoodRoad(state           ,destination        ){
 if(state.routes.length>=MAX_ROUTES)return null;
 const season=geo.season(state.turn),next=geo.season(state.turn+1);
 const towns=state.towns.filter(t=>people(t)>0);
 const buffer=(t     )=>foodReserveTarget(people(t),season,next);
 const candidates=towns.flatMap(to=>{
  if(destination!==undefined&&to.id!==destination)return [];
  const missing=Math.max(0,buffer(to)-to.stocks.food),room=STORAGE_CAP-to.stocks.food;
  if(room<=0)return [];
  return towns.flatMap(from=>{
   const spare=from.stocks.food-demandOf(people(from),season)-demandOf(people(from),next);
   if(from.id===to.id||from.stocks.food<=to.stocks.food||spare<=0||from.stocks.timber+to.stocks.timber<=0||
      state.routes.some(r=>r.from===from.id&&r.to===to.id))return [];
   return [{from,to,missing,spare}];
  });
 }).sort((a,b)=>b.missing-a.missing||a.to.stocks.food-b.to.stocks.food||b.spare-a.spare||a.to.id-b.to.id||a.from.id-b.from.id).slice(0,SEARCH_MAX);
 for(const item of candidates){
  const {from,to}=item;
  const quote=depthRules.step(state,{type:'open-route',from:from.id,to:to.id,good:'food',funding:'joint'},geo);
  if(!quote.ok)continue;
  const road=quote.state.routes.at(-1) ;
  const fromTimber=from.stocks.timber-quote.state.towns.find(t=>t.id===from.id) .stocks.timber;
  const toTimber=road.cost-fromTimber;
  return Object.freeze({from:from.id,to:to.id,fromName:from.name,toName:to.name,tile:from.tile,
   fromTimber,toTimber,cost:road.cost,capacity:road.capacity});
 }
 return null;
}
