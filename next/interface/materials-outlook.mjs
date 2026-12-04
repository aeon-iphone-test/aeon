import {depthGeography as geo} from '../engine/depth-geography.mjs';
import {activeCropPotential,demandOf,FARM_PER_WORKER,workersOf} from '../gameplay/depth.mjs';

/** Guide a real work choice, never advance or assume a food shipment. */
export function suggestMaterialsReserve(view){
 const era=view?.world?.era,p=era?.progress,log=view?.chronicle;
 if(p?.objective!=='achieved'||!p.technologies.includes('guilds')||!p.technologies.includes('commons')||
    !log||log.mandate?.stage==='finished'||log.mandateCanFinish)return null;
 const base=era.world.realms[0]?.state.base;
 if(!base)return null;
 const turn=base.turn,now=geo.season(turn),next=geo.season(turn+1);
 const candidates=[];
 for(const t of base.towns){
   if(t.focus!=='materials'||!base.routes.some(r=>r.from===t.id&&r.capacity>0&&r.good==='timber'))continue;
   const population=t.adults+t.youth+t.elders;
   if(!population)continue;
   const first=demandOf(population,now),second=demandOf(population,next);
   const inbound=base.routes.filter(r=>r.to===t.id&&r.good==='food').reduce((n,r)=>n+r.lastShipped,0);
   if(t.stocks.food>=first+second||t.stocks.food>=first&&inbound>=second)continue;
   const farm=Math.min(workersOf(t)*FARM_PER_WORKER,activeCropPotential(base,geo,t.tile,log.weatherFrom).food);
   if(farm<=0)continue;
   candidates.push({t,first,second,inbound,shortfall:first+second-t.stocks.food});
 }
 const item=candidates.sort((a,b)=>b.shortfall-a.shortfall||a.t.id-b.t.id)[0];
 if(!item)return null;
 const {t,first,second,inbound}=item;
 return {step:'materials-meal-reserve',tone:'warn',label:t.name+': protect the timber crew',
  detail:'Food in stock: '+t.stocks.food+'. Next two meals: '+(first+second)+'. Last incoming delivery: '+inbound+
   '. In Work, Materials with meal reserve farms when stocks are too low. It can reduce timber output; future deliveries are not assured.',
  actionLabel:'Open '+t.name+' work',action:{kind:'town',tileId:t.tile,tab:'work'}};
}
