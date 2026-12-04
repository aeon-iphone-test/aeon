/** Rival offers reflect a real completed exchange and the proposing realm's own needs. They are not orders. */
                                                                      
import {adaptNativeMultiAudit,                 } from './campaign-rival-treaty-audit.mjs';
import {decideRivalTreaty,                   } from '../gameplay/rival-treaty-policy.mjs';

                                                                            
                                                                                                                        
export function playerTreatyOffer(port                                           ,realm    )           {
 if(realm!==2&&realm!==3)return null;
 const world=port.snapshot().world.era.world,season=world.turn;
 if(season<2||!world.relations.some(r=>(r.a===1&&r.b===realm)&&r.stance==='truce'&&r.until===season+1))return null;
 const frames=port.settledRivalFrames(),current=frames.at(-1);
 if(current?.season!==season||!current.market)return null;
 const latest=current.actors.find(a=>a.id===realm);
 if(!latest)return null;
 const actorObservations=frames.flatMap(f=>{
  const owned=f.actors.find(a=>a.id===realm);
  return owned?[{turn:f.season,towns:owned.towns}]:[];
 });
 let settled             ,history               ;
 try{
  settled=adaptNativeMultiAudit(current.market);
  history=frames.slice(0,-1).flatMap(f=>f.market?[adaptNativeMultiAudit(f.market)]:[]);
 }catch{return null;} // Evidence must be complete; unsupported data must not affect normal play.
 const chosen=decideRivalTreaty({actor:realm,season,actorTechs:latest.technologies,relations:world.relations,settled,history,actorObservations});
 if(!chosen.renew||chosen.partner!==1||!chosen.reason||!chosen.evidence)return null;
 const endpoints=chosen.evidence                                                                 ;
 const tid=chosen.reason==='essential-import'?endpoints.to.town:endpoints.from.town;
 const town=world.realms.find(r=>r.id===realm)?.state.base.towns.find(t=>t.id===tid);
 return town?Object.freeze({actor:realm,season,town:town.name,quantity:endpoints.posted,reason:chosen.reason}):null;
}
