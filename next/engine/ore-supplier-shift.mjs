import {demandOf,workersOf,potentials,STORAGE_CAP} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {TRADE_MAX_DISTANCE} from '../gameplay/interrealm-trade.mjs';
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';

let scoped=null;
const pop=t=>t.adults+t.youth+t.elders;
const paid=(audit,lot,signed,realm)=>audit.accounts
 .find(x=>x.realm===realm)?.settlements.filter(x=>x.receiptId===audit.turn+':'+lot.offer.id&&x.delta===signed).length===1;

export function withActualOreSupply(world,audit,run){
 const prior=scoped;scoped=null;
 try{
  if(audit?.turn===world.turn){
   for(const lot of audit.lots??[]){
    const {offer:{from,to,good},units,cost}=lot;
    if(good!=='ore'||units!==1||!Number.isSafeInteger(cost)||cost<1||from.realm===1||to.realm===1||
      !paid(audit,lot,cost,from.realm)||!paid(audit,lot,-cost,to.realm))continue;
    const pact=world.relations.find(r=>r.a===Math.min(from.realm,to.realm)&&r.b===Math.max(from.realm,to.realm));
    if(!pact||!trucePermitsDelivery(pact,world.turn))continue;
    const base=world.realms.find(r=>r.id===from.realm)?.state.base;
    const customer=world.realms.find(r=>r.id===to.realm)?.state.base.towns.find(t=>t.id===to.town);
    if(!base||!customer||pop(customer)<=0)continue;
    const season=geo.season(base.turn),destination=base.world.tiles[customer.tile];
    const site=base.towns.find(t=>{
     if(!destination||t.focus!=='materials'||t.health<75||pop(t)<=0||t.warnings.includes('hunger')||t.stocks.ore!==0||
       t.stocks.timber!==STORAGE_CAP||workersOf(t)<1||t.stocks.food<demandOf(pop(t),season)+demandOf(pop(t),(season+1)%4)||
       potentials(base.world,geo,t.tile,season).ore<1||
       !base.routes.some(q=>q.good==='food'&&q.to===t.id&&q.lastShipped>0))return false;
     const origin=base.world.tiles[t.tile];
     return origin&&Math.max(Math.abs(origin.x-destination.x),Math.abs(origin.y-destination.y))<=TRADE_MAX_DISTANCE&&
       (geo.route(base.world,t.tile,customer.tile)?.capacity??0)>0;
    });
    if(site){scoped={seed:world.seed,turn:world.turn,tile:site.tile,town:site.id};break;}
   }
  }
  return run();
 }finally{scoped=prior;}
}

export function canReclaimForPaidSupply(state,t,ordinary,pot,season){
 return Boolean(scoped&&scoped.seed===state.world.seed&&scoped.turn===state.turn&&scoped.tile===t.tile&&scoped.town===t.id&&
  t.focus==='materials'&&t.health>=75&&!t.warnings.includes('hunger')&&t.stocks.timber===STORAGE_CAP&&t.stocks.ore===0&&
  t.stocks.food>=demandOf(pop(t),season)+demandOf(pop(t),(season+1)%4)&&ordinary.timber>0&&ordinary.ore<pot.ore);
}
