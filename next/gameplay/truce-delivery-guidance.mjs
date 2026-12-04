                                                                  
import {resolve,TRUCE_MIN_TRUST} from './polity.mjs';
import {treatyClaimBlock} from '../engine/polity-validation.mjs';
import {trucePermitsDelivery} from './interrealm-window.mjs';

/** Explain only the next treaty condition; a valid treaty never guarantees an actual shipment. */
export function nextDeliveryTreatyGuidance(relation                   ,currentTurn       )       {
  const next=currentTurn+1;
  if(trucePermitsDelivery(relation,next))return 'Next season '+next+': truce in force. Other trade requirements still apply.';
  if(relation?.stance==='truce'&&relation.until>currentTurn)
    return 'Truce ends before delivery in season '+next+'. It cannot be renewed while active.';
  const trust=relation?.trust??0;
  if(trust<TRUCE_MIN_TRUST)
    return 'No truce for season '+next+'. Offering one requires trust '+TRUCE_MIN_TRUST+' (now '+trust+').';
  return 'No truce for season '+next+'. You can offer one now.';
}

/** Current ordinary territorial action, not an order or a prediction of a later close. */
export function describeClaimConsequence(world            ,tile       ,hasSurveying        )             {
  if(!hasSurveying)return null;
  const blocked=treatyClaimBlock(world,1,tile);
  if(blocked?.length)return 'Claim blocked by '+blocked.map(p=>p.name+' through Season '+(p.until-1)).join(', ')+'.';
  const current=resolve(world,1,{type:'mark-claim',tile});
  if(!current.ok)return null;
  const cost=current.relations.flatMap(r=>{
    if(r.a!==1&&r.b!==1)return [];
    const prior=world.relations.find(x=>x.a===r.a&&x.b===r.b);
    if(!prior||prior.trust<=r.trust)return [];
    const name=world.realms.find(x=>x.id===(r.a===1?r.b:r.a))?.name;
    return name?[name+' −'+(prior.trust-r.trust)+' trust']:[];
  });
  return cost.length?'Marking this claim now: '+cost.join(', ')+'.':null;
}
