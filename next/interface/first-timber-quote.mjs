import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {demandOf,depthRules,STORAGE_CAP} from '../gameplay/depth.mjs';
const residents=t=>t.adults+t.youth+t.elders;

/** Quote a lawful first timber route, including rebuilding cost if the same lane is occupied. No orders are placed. */
export function suggestFirstTimberRoute(view){
 const s=view?.world?.era, home=s?.world.realms[0]?.state, base=home?.base;
 if(!base||s.progress.era!=='commonwealth'||s.progress.objective==='achieved'||
    s.progress.achievements.includes('active-haul')||base.routes.length>1)return null;
 const towns=base.towns.filter(x=>residents(x)>0&&x.health>=60);
 if(towns.length!==2)return null;
 const one=base.routes[0];
 const season=geo.season(base.turn),next=geo.season(base.turn+1);
 if(towns.some(t=>t.stocks.food<demandOf(residents(t),season)))return null;
 if(one){
    // An unaudited new route or a food shortfall is not evidence that a cargo switch makes sense.
    if(one.good!=='food'||one.lastShipped!==0||one.load!=='food-buffer'||
       !home.civic.report.deliveries.some(d=>d.route===one.id&&d.units===0)||
       (view.chronicle?.rows??[]).slice(-2).filter(r=>r.foodHaul===0&&r.actual===r.needed).length!==2)return null;
    const t=towns.find(q=>q.id===one.to);
    if(!t||t.stocks.food<demandOf(residents(t),season)+demandOf(residents(t),next))return null;
 }
 const quotes=[];
 for(const from of towns)for(const to of towns){
    if(from.id===to.id||one&&(one.from!==from.id||one.to!==to.id))continue;
    const start=one?depthRules.step(base,{type:'close-route',route:one.id},geo):{ok:true,state:base};
    if(!start.ok)continue;
    const q=depthRules.step(start.state,{type:'open-route',from:from.id,to:to.id,good:'timber',funding:'joint'},geo);
    if(!q.ok)continue;
    const after=q.state, route=after.routes.at(-1), a=after.towns.find(t=>t.id===from.id),b=after.towns.find(t=>t.id===to.id);
    const stored=Math.min(a.stocks.timber,STORAGE_CAP-b.stocks.timber,route.capacity);
    if(stored<1)continue;
    quotes.push({from,to,stored,route,sourceCost:from.stocks.timber-a.stocks.timber,targetCost:to.stocks.timber-b.stocks.timber});
 }
 const q=quotes.sort((a,b)=>b.stored-a.stored||a.route.cost-b.route.cost||a.from.id-b.from.id)[0];
 if(!q)return null;
 const {from,to,stored,route,sourceCost,targetCost}=q;
 return {step:'first-timber-haul',tone:'info',label:'First timber haul: '+from.name+' → '+to.name,
  detail:(one?'The food road has not shipped and its destination has reserves. Close it before reopening this lane for Timber. ':'Open a Timber road from this town. ')+
   'Construction costs '+route.cost+' timber ('+sourceCost+' here, '+targetCost+' at the destination). Current stocks after fees can cover up to '+stored+' units; the next actual haul is not guaranteed.',
  actionLabel:one?'Inspect the idle road':'Open '+from.name+' routes',
  action:one?{kind:'route',routeId:one.id}:{kind:'town',tileId:from.tile,tab:'routes'}};
}
