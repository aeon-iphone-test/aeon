/** Disposable audited close for two legal food lots. Published campaign and its save reader do not use it. */
                                                                 
import {demandOf,STORAGE_CAP} from '../gameplay/depth.mjs';
import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';
import {depthGeography} from './depth-geography.mjs';
import {previewProtectedMarketBatch} from './market-reservations.mjs';
                                                             
                                                                      
import {forkRivalEraBatchPort} from './rival-era.mjs';
                                                  
import {validateCivic} from './region-validation.mjs';
import {array,integer,record,requireValid} from './validation.mjs';

                                                                   
                                                                                                 
                                                                                                       
                                               
const own=(w            ,e                      )=>w.realms[e.realm-1].state.base.towns.find(t=>t.id===e.town);
const edges=(path                  )=>new Set(path.slice(1).map((t,i)=>[t,path[i] ].sort((a,b)=>a-b).join(':')));
const people=(town                                           )=>town.youth+town.adults+town.elders;

const stockKey=(good                      )=>good==='wood'?'timber':good;

export function closeProtectedFoodMarket(source             ,terms                                              ,opening          ){
 return closeBatch(source,terms,opening,false);
}
export function closeObservedProtectedMarket(source             ,terms                                                    ,opening          ,renewal      ,relay        ,pairedTown        ,toolDispatch        ,harvestTown        ){
 return closeBatch(source,terms,opening,true,renewal,relay,pairedTown,toolDispatch,harvestTown);
}

function auditBatch(world            ,planned                                              ,
    opening         ,observed        ){
  const accounts=world.realms.map(realm=>{
    const finance=realm.state.civic;
    const initial=opening[realm.id];
    requireValid(integer(initial,0,10_000),'Invalid domestic opening.');
    const {receipts,spent}=finance.report;
    requireValid(finance.treasury===initial+receipts-spent,'Domestic treasury does not reconcile.');
    const population=realm.state.base.towns.reduce((n,t)=>n+people(t),0);
    const reserve=finance.priorities.slice(0,adminSlots(population)).reduce((n,key)=>n+PROGRAM_COST[key],0);
    return {realm:realm.id,credits:finance.treasury,reserve,initial,receipts,spent};
  });
  function pathFor(o              ){
    requireValid(o.good==='food'||observed,'Unobserved close accepts only food.');
    const pair=world.relations.find(r=>r.a===Math.min(o.from.realm,o.to.realm)&&r.b===Math.max(o.from.realm,o.to.realm));
    const a=own(world,o.from),b=own(world,o.to);
    requireValid(pair&&trucePermitsDelivery(pair,world.turn)&&a&&b&&people(a)>0&&people(b)>0,'Food lane is not eligible.');
    const path=depthGeography.route(world.realms[o.from.realm-1].state.base.world,a.tile,b.tile);
    const current=depthGeography.season(world.turn);
    const stock=stockKey(o.good);
    let reserve=demandOf(people(a),current),target=demandOf(people(b),current);
    if(observed){
      const endpoint=o                 ;
      requireValid(endpoint.sourceBefore===a.stocks[stock]&&endpoint.destinationBefore===b.stocks[stock]&&
        integer(endpoint.sourceReserve,0,STORAGE_CAP)&&integer(endpoint.destinationTarget,0,10_000),
        'Observed market stock terms disagree with the world.');
      if(o.good==='food')requireValid(endpoint.sourceReserve===reserve&&endpoint.destinationTarget===target,
        'Observed meal reserve disagrees with actual demand.');
      reserve=endpoint.sourceReserve;target=endpoint.destinationTarget;
    }
    requireValid(path&&integer(o.executable,1,path.capacity)&&a.stocks[stock]-o.executable>=reserve&&
      b.stocks[stock]+o.executable<=Math.min(STORAGE_CAP,target),'Market lane exceeds physical route or reserve.');
    return edges(path.path);
  }
  if(planned)requireValid(Array.isArray(planned.additional)&&planned.additional.length<=256,'Too many food offers.');
  const lots=planned?(()=>{
    const first=pathFor(planned.primary);
    const additional=planned.additional.filter(o=>o.good==='food'&&
      [...pathFor(o)].every(edge=>!first.has(edge)));
    return previewProtectedMarketBatch(planned.primary,additional,accounts).lots;
  })():[];
  const closed=accounts.map(a=>{
    const settlements=lots.flatMap(l=>{
      const s=l.offer.from.realm===a.realm?l.cost:l.offer.to.realm===a.realm?-l.cost:0;
      return s?[{receiptId:world.turn+':'+l.offer.id,delta:s}]:[];
    });
    const closing=a.credits+settlements.reduce((n,p)=>n+p.delta,0);
    return {realm:a.realm,opening:a.initial,receipts:a.receipts,spent:a.spent,domesticClosing:a.credits,settlements,closing};
  });
  requireValid(closed.every(a=>integer(a.closing,0,10_000))&&
    closed.reduce((n,a)=>n+a.closing-a.domesticClosing,0)===0,'Paid food close is not conserved.');
  return {turn:world.turn,lots,accounts:closed};
}

                                                               

function closeBatch(source             ,terms                                                                   ,
    opening                   ,observed        ,renewal      ,relay        ,pairedTown        ,toolDispatch        ,harvestTown        ){
  const before=source.snapshot().era.world;
  let stage                                                                                         
                                                                                                        
                                                                                          ;

  const draft=forkRivalEraBatchPort(source,world=>{
    const planned=terms(world);
    const initials=opening??Object.fromEntries(before.realms.map(r=>[r.id,r.state.civic.treasury]))            ;
    const prepared=auditBatch(world,planned,initials,observed);
    stage={world,lots:prepared.lots,accounts:prepared.accounts};
    return prepared.lots.map(l=>({from:l.offer.from,to:l.offer.to,good:stockKey(l.offer.good),units:l.units}));
  },opening,renewal,pairedTown);

  const step=draft.submit(harvestTown!==undefined?{type:'advance',harvestTown}         :toolDispatch!==undefined?{type:'advance',toolDispatch}         :relay===undefined?{type:'advance'}:{type:'advance',relay});
  requireValid(step.ok&&stage,step.ok?'Missing draft audit.':step.reason);
  for(const m of stage.lots){
    const after=step.state.era.world;
    const stock=stockKey(m.offer.good);
    requireValid(own(after,m.offer.from) .stocks[stock]===own(stage.world,m.offer.from) .stocks[stock]-m.units&&
      own(after,m.offer.to) .stocks[stock]===own(stage.world,m.offer.to) .stocks[stock]+m.units,
      'Market batch stock audit does not reconcile.');
  }
  const next=Object.fromEntries(stage.accounts.map(a=>[a.realm,a.closing]))                          ;
  return {draft,audit:{turn:step.state.era.world.turn,lots:stage.lots,accounts:stage.accounts},next};
}


/** Restore verified post-market stock, reverse each settled lot, then replan up to two from historical terms. */
export function verifyObservedMarketClose(after            ,saved        ,
    terms                                                       )                     {
  record(saved,['turn','lots','accounts']);
  requireValid(after.turn===saved.turn,'Market close belongs to a different turn.');
  array(saved.lots,2);array(saved.accounts,3);
  requireValid(saved.accounts.length===3,'Market close requires three accounts.');
  const openings                                ={};
  for(const raw of saved.accounts){
    record(raw,['realm','opening','receipts','spent','domesticClosing','settlements','closing']);
    requireValid(integer(raw.realm,1,3)&&integer(raw.opening,0,10_000)&&
      openings[raw.realm           ]===undefined,'Invalid archived opening.');
    openings[raw.realm           ]=raw.opening;
  }
  const touched=new Set        ();
  const reversed=new Map                                                        ();
  for(const raw of saved.lots){
    record(raw,['offer','units','cost']);
    const o=raw.offer;
    record(o,['id','from','to','good','executable','quote','net','sourceBefore','sourceReserve','destinationBefore','destinationTarget']);
    requireValid((['food','wood','ore','tools']         ).some(k=>k===o.good)&&integer(raw.units,1,STORAGE_CAP),
      'Invalid archived market lot.');
    const units=raw.units;
    const good=stockKey(o.good                         );
    for(const [e,delta] of [[o.from,units],[o.to,-units]]         ){
      record(e,['realm','town']);
      requireValid(integer(e.realm,1,3)&&integer(e.town,1,10_000),'Invalid archived endpoint.');
      const k=e.realm+':'+e.town;
      requireValid(!touched.has(k),'Archive reused a market endpoint.');
      touched.add(k);
      reversed.set(k,{good,units:delta});
    }
  }
  let done=0;
  const realms=after.realms.map(r=>{
    const base=r.state.base;
    const towns=base.towns.map(t=>{
      const movement=reversed.get(r.id+':'+t.id);
      if(!movement)return t;
      const amount=t.stocks[movement.good]+movement.units;
      requireValid(integer(amount,0,STORAGE_CAP),'Reversed market stock exceeds bounds.');
      done++;
      return {...t,stocks:{...t.stocks,[movement.good]:amount}};
    });
    const local={...base,towns};
    validateCivic(r.state.civic,local,true);
    return {...r,state:{...r.state,base:local}};
  })                                    ;
  requireValid(done===touched.size,'Unknown archived market endpoint.');
  const domestic={...after,realms};
  const recalculated=auditBatch(domestic,terms(domestic),openings            ,true);
  requireValid(JSON.stringify(recalculated)===JSON.stringify(saved),'Market archive disagrees with repricing.');
  return recalculated;
}
