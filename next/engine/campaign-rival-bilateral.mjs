/** Derive a joint rival decision only from the bounded, authenticated Chronicle window. */
                                                                      
import {adaptNativeMultiAudit,                                   } from './campaign-rival-treaty-audit.mjs';
import {selectBilateralIntent,                           } from '../gameplay/bilateral-exchange-intent.mjs';
                                                                            
const rival=(n       )           =>n===2||n===3;
const kept=(t             )=>t.good==='food'&&t.posted>0&&t.cost>0&&t.sourceAfter>=t.sourceReserve;

export function bilateralRivalIntent(port                                           ){
 const world=port.snapshot().world.era.world,season=world.turn;
 const truce=world.relations.find(r=>r.a===2&&r.b===3);
 if(!truce||truce.stance!=='truce'||truce.until!==season+1)return null;
 const frames=port.settledRivalFrames(),now=frames.at(-1),prior=frames.at(-2);
 if(!now?.market||now.season!==season||prior?.season!==season-1)return null;
 if(!now.actors.every(a=>a.technologies.includes('civil-charter')))return null;
 const town=(frame           ,actor       ,id       )=>frame.actors.find(a=>a.id===actor)?.towns.find(t=>t.id===id)?.hungry;
 let current             ,history               ;
 try{
  current=adaptNativeMultiAudit(now.market);
  history=frames.slice(0,-1).flatMap(f=>f.market?[adaptNativeMultiAudit(f.market)]:[]);
 }catch{return null;}
 const lots              =[];
 for(const t of current.trades){
  if(!kept(t)||!rival(t.from.realm)||!rival(t.to.realm))continue;
  const buyer=t.to.realm,seller=t.from.realm,buyerTown=t.to.town,sellerTown=t.from.town;
  const bp=town(prior,buyer,buyerTown),bn=town(now,buyer,buyerTown),sp=town(prior,seller,sellerTown),sn=town(now,seller,sellerTown);
  if(bp===undefined||bn===undefined||sp===undefined||sn===undefined)continue;
  const seen=history.filter(a=>a.turn<season&&a.trades.some(l=>kept(l)&&l.from.realm===seller&&l.from.town===sellerTown&&l.to.realm===buyer)).map(a=>a.turn);
  lots.push({id:t.id,buyer,seller,buyerTown,sellerTown,units:t.posted,cost:t.cost,sourceBefore:t.sourceBefore,
   sourceReserve:t.sourceReserve,buyerTownHungry:[bp,bn],sellerTownHungry:[sp,sn],sellerPriorSettledSeasons:seen});
 }
 const result=selectBilateralIntent({season,truce,lots});
 return result.intent==='preserve-exchange'?Object.freeze({...result,season}):null;
}
