/** Disposable exact branches: a preview never mutates the live Chronicle. */
import {createCivicDevelopmentChronicleCampaign,DIPLOMACY_CHRONICLE_MAGIC,createPrivateIndustrialEraTrial,INDUSTRIAL_TRIAL_MAGIC} from './campaign-chronicle.mjs';
import {GEOGRAPHIC_RIVAL_STOCK_MAGIC} from './audited-fiscal-close.mjs';
import {createGeographicRivalStockCampaign,createRivalStockCampaign} from './project-fiscal-campaign.mjs';
import {committedYearRow} from '../gameplay/era-year-evidence.mjs';
import {eraRules} from '../gameplay/era.mjs';
import {CLAIM_RANGE,TRUCE_BLOCK_RANGE,legal} from '../gameplay/polity.mjs';
                                                         
                                                             
import * as industry from '../gameplay/economic-demand.mjs';
import * as payment from '../gameplay/market-payment.mjs';
import * as price from '../gameplay/local-market.mjs';
import {conflict} from './polity-validation.mjs';
import {depthGeography} from './depth-geography.mjs';
import {suggestFrontierSponsor} from '../gameplay/polity-frontier-expedition.mjs';
import {demandOf} from '../gameplay/depth.mjs';
import {requireValid} from './validation.mjs';

const oldCampaign=createRivalStockCampaign(industry,payment),geoCampaign=createGeographicRivalStockCampaign(industry,payment);
const recallCampaign=createGeographicRivalStockCampaign(industry,payment,true,true,true);
const frontierCampaign=createGeographicRivalStockCampaign(industry,payment,true,true);
const housingCampaign=createGeographicRivalStockCampaign(industry,payment,true);
const industrialCampaign=createPrivateIndustrialEraTrial(industry,payment,{spareShift:'new-games'});
const ordinaryCampaign=createCivicDevelopmentChronicleCampaign(industry,payment);
const isChronicle=bytes=>bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC)||bytes.startsWith(INDUSTRIAL_TRIAL_MAGIC);
const diplomaticCampaign={resume:(bytes,...args)=>(bytes.startsWith(INDUSTRIAL_TRIAL_MAGIC)?industrialCampaign:ordinaryCampaign).resume(bytes,...args)};
/** Exact committed rates from a disposable, proof-verified industrial close. Never changes the live port. */
export function forecastIndustrialFreight(bytes,command){
 const p=industrialCampaign.resume(bytes,eraRules,price),turn=p.snapshot().world.era.world.turn;
 if(command?.type!=='advance-industrial-freight'||command.turn!==turn)return Object.freeze({ok:false,reason:'Choose a current industrial freight action.'});
 const result=p.submit(command);
 if(!result.ok)return result;
 const s=p.snapshot(),b=s.world.era.world.realms[0].state.base;
 return Object.freeze({ok:true,turn:b.turn,produced:b.ledger.produced.tools,delivered:b.routes.find(r=>r.id===command.route)?.lastShipped??0,
  meals:b.ledger.consumed.food,checkpoint:p.checkpoint()});
}
const from=(anchor       ,idleHousing=false,expeditions=false,recall=false)=>(recall?recallCampaign:expeditions?frontierCampaign:idleHousing?housingCampaign:anchor.startsWith(GEOGRAPHIC_RIVAL_STOCK_MAGIC)?geoCampaign:oldCampaign).resume(anchor,eraRules,price);
// Replay the bounded Chronicle once, then prepare disposable native branches from the same exact basis.
const basis=bytes=>isChronicle(bytes)
 ?{fresh:()=>diplomaticCampaign.resume(bytes,eraRules,price),pair:undefined,expeditions:true}
 :{fresh:()=>from(bytes),pair:undefined,expeditions:false};
const choices=['food-security','materials','surplus-exports']         ;
function settle(p                        ,pair      ){
 const before=p.snapshot().world;
 const step=p.submit({type:'advance'},pair);
 requireValid(step.ok,step.ok?'':'Forecast season was refused: '+step.reason);
 const next=p.snapshot(),row=committedYearRow(before,next.world),audit=next.audit ;
 const receipts=audit.lots.filter(l=>l.offer.from.realm===1||l.offer.to.realm===1).map(l=>
  Object.freeze({direction:l.offer.from.realm===1?'sell'         :'buy'         ,good:l.offer.good,quantity:l.units,cost:l.cost}));
 const treasury=audit.accounts.find(a=>a.realm===1) .closing;
 return {next,row,treasury,receipts:Object.freeze(receipts)};
}
export function forecastTradeChoices(bytes       ,includeHold=false) {
 const {fresh,pair,expeditions}=basis(bytes);
 const options=includeHold&&isChronicle(bytes)?[...choices,'hold-imports'         ,'retain-tools'         ,'food-and-tools'         ]:choices;
 return Object.freeze(options.map(preference=>{
  const p=fresh();
  requireValid(p.selectTradePreference(preference).ok,'Forecast priority was refused.');
  const {next,row,treasury,receipts}=settle(p,pair);
  const toolsStock=next.world.era.world.realms[0].state.base.towns.reduce((n,t)=>n+t.stocks.tools,0);
  return Object.freeze({preference,turn:row.turn,mealsNeeded:row.needed,mealsMet:row.actual,
   tools:row.toolsMade,toolsStock,treasury,migration:row.migrationMoves,receipts});
 }));
}
function availableBorderClaims(world            ,partner    ){
 const home=world.realms[0].state.base,board=home.world,tiles=board.tiles;
 const near=world.realms[partner-1].state.base.towns.map(x=>tiles[x.tile] );
 const ids=new Set        ();
 for(const t of home.towns){
  const origin=tiles[t.tile] ;
  for(let y=Math.max(0,origin.y-CLAIM_RANGE);y<=Math.min(board.height-1,origin.y+CLAIM_RANGE);y++){
   for(let x=Math.max(0,origin.x-CLAIM_RANGE);x<=Math.min(board.width-1,origin.x+CLAIM_RANGE);x++){
    if(near.some(n=>Math.max(Math.abs(n.x-x),Math.abs(n.y-y))<=TRUCE_BLOCK_RANGE))ids.add(y*board.width+x);
   }
  }
 }
 return [...ids].filter(tile=>{
  const claim={type:'mark-claim',tile}         ;
  return legal(world,1,claim)===null&&conflict(world,1,claim)===undefined;
 }).sort((a,b)=>a-b);
}
export function forecastTreatyRenewal(bytes       ,partner    ){
 const {fresh,pair,expeditions}=basis(bytes);
 requireValid(partner===2||partner===3,'Invalid forecast partner.');
 return Object.freeze([false,true].map(renewed=>{
  const p=fresh();
  if(renewed){
   const renew=p.submit({type:'renew-truce',realm:partner});
   requireValid(renew.ok,renew.ok?'':'Renewal is not available: '+renew.reason);
  }
  const {next,row,treasury,receipts}=settle(p,pair);
  const canClaim=next.world.era.progress.technologies.includes('surveying');
  const world=next.world.era.world, sites=canClaim?availableBorderClaims(world,partner):[];
  let expedition                                                                                                
                                                                                                                             =null;
  if(expeditions){
   const own=world.realms[0] .state.base;
   // Bound inspection; no claim can be described as funded from map eligibility alone.
   const candidate=sites.slice(0,24).flatMap(tile=>{
    const found={type:'found',tile,name:'Forecast outpost'}         ;
    if(legal(world,1,found)!==null||conflict(world,1,found)!==undefined)return [];
    const plan=suggestFrontierSponsor(own,depthGeography,tile);
    return plan?[plan]:[];
   }).sort((a,b)=>a.routeCost-b.routeCost||a.tile-b.tile)[0];
   // Both accepted native commands run only on this disposable branch. No live mutation or saved effects.
   if(candidate&&p.submit({type:'mark-claim',tile:candidate.tile}).ok&&p.submit({
    type:'found-expedition',tile:candidate.tile,name:'Forecast outpost',sponsor:candidate.sponsorId,
   }).ok){
    const formed=p.snapshot().world.era.world.realms[0] .state.base;
    const source=formed.towns.find(t=>t.tile===candidate.tile) ;
    const season=depthGeography.season(formed.turn),example=formed.towns.flatMap(t=>{
      const count=t.adults+t.youth+t.elders;
      const deficit=demandOf(count,season)-t.stocks.food;
      if(t.id===source.id||count<=0||deficit<=0)return [];
      const path=depthGeography.route(formed.world,source.tile,t.tile);
      if(!path||path.cost>source.stocks.timber+t.stocks.timber)return [];
      return [{t,path,deficit}];
    }).sort((a,b)=>b.deficit-a.deficit||a.path.cost-b.path.cost||a.t.id-b.t.id)[0];
    let supplyRoad;
    if(example&&p.submit({type:'open-route',from:source.id,to:example.t.id,good:'food',funding:'joint',load:'reserve'}).ok){
     const paid=Math.min(source.stocks.timber,example.path.cost);
     supplyRoad=Object.freeze({destination:example.t.name,originTimber:paid,destinationTimber:example.path.cost-paid,
      cost:example.path.cost,capacity:example.path.capacity});
    }
    expedition=Object.freeze({tile:candidate.tile,sponsor:own.towns.find(t=>t.id===candidate.sponsorId) .name,
     people:candidate.crew.youth+candidate.crew.adults,food:candidate.cargo.food,timber:candidate.cargo.timber,travelFood:candidate.travelFood,
     ...(supplyRoad?{supplyRoad}:{})});
   }
  }
  return Object.freeze({renewed,turn:row.turn,treasury,receipts,claims:sites.length,...(expeditions?{expedition}:{})});
 }));
}

/** Compare the exact current fiscal plan with bounded one-program pauses, without committing. */
export function forecastCivicFunding(bytes       ){
 const {fresh,pair,expeditions}=basis(bytes);
 const live=fresh(),current=live.snapshot().world.era.world.realms[0].state.civic.priorities;
 const roadsFirst=isChronicle(bytes)&&current.indexOf('roads')>0;
 const plans=[{pause:null,priorities:current,roadsFirst:false},
  ...current.filter(p=>p==='granary'||p==='roads'||p==='clinic').map(p=>({pause:p,priorities:current.filter(q=>q!==p),roadsFirst:false})),
  ...(roadsFirst?[{pause:null,priorities:['roads'         ,...current.filter(p=>p!=='roads')],roadsFirst:true}]:[])];
 return Object.freeze(plans.map(({pause,priorities,roadsFirst},index)=>{
  const p=index===0?live:fresh();
  if(pause||roadsFirst){const command=p.submit({type:'set-programs',priorities});requireValid(command.ok,command.ok?'':'Funding preview was refused: '+command.reason);}
  const {next,row,treasury,receipts}=settle(p,pair);
  const own=next.world.era.world.realms[0].state;
  return Object.freeze({pause,...(roadsFirst?{roadsFirst:true         }:{}),turn:row.turn,mealsNeeded:row.needed,mealsMet:row.actual,treasury,receipts,
   foodStock:own.base.towns.reduce((n,t)=>n+t.stocks.food,0),
   spent:own.civic.report.spent,stability:own.civic.stability,funded:Object.freeze([...own.civic.report.funded])});
 }));
}

/** Exact next close at each currently legal band; same queued programs, market priority and rival policy. */
export function forecastCivicTaxes(bytes       ){
 const {fresh,pair,expeditions}=basis(bytes);
 const live=fresh(),initial=live.snapshot().world.era;
 const current=initial.world.realms[0] .state.civic.tax;
 const options                   =['low','standard','high'];
 return Object.freeze(options.filter(band=>band===current||!eraRules.canApply(initial,{type:'set-tax',band})).map(band=>{
  const p=current===band?live:fresh();
  if(current!==band){
   const command=p.submit({type:'set-tax',band});
   requireValid(command.ok,command.ok?'':'Tax comparison refused: '+command.reason);
  }
  const {next,row,treasury,receipts}=settle(p,pair);
  const civic=next.world.era.world.realms[0] .state.civic;
  return Object.freeze({band,current:current===band,turn:row.turn,taxReceipts:civic.report.receipts,
   spent:civic.report.spent,funded:Object.freeze([...civic.report.funded]),treasury,stability:civic.stability,
   mealsMet:row.actual,mealsNeeded:row.needed,receipts});
 }));
}

/** A disposable four-close tax comparison without future discretionary player orders. */
export function forecastTemporaryCivicTax(bytes       ){
 requireValid(isChronicle(bytes),'Temporary tax comparison requires a full Chronicle save.');
 const original=diplomaticCampaign.resume(bytes,eraRules,price), opening=original.snapshot().world.era;
 const current=opening.world.realms[0] .state.civic.tax;
 requireValid(opening.progress.objective==='achieved'&&current!=='high'&&
   !eraRules.canApply(opening,{type:'set-tax',band:'high'}),'Temporary high tax is not available from this budget.');
 const choices=['unchanged','temporary-high']         ;
 return Object.freeze(choices.map((policy,index)=>{
   const fork=index===0?original:diplomaticCampaign.resume(bytes,eraRules,price);
   const seasons=[];
   for(let step=0;step<4;step++){
    const selected=policy==='temporary-high'&&step<2?'high':current;
    const own=fork.snapshot().world.era.world.realms[0] .state;
    if(own.civic.tax!==selected){
     const set=fork.submit({type:'set-tax',band:selected});
     requireValid(set.ok,set.ok?'':'Tax comparison refused: '+set.reason);
    }
    const close=fork.submit({type:'advance'});
    requireValid(close.ok,close.ok?'':'Tax comparison advance refused: '+close.reason);
    const after=fork.snapshot(), row=after.chronicle.rows.at(-1) ;
    const state=after.world.era.world.realms[0] .state;
    const spentOnImports=after.audit .lots.filter(l=>l.offer.to.realm===1).reduce((n,l)=>n+l.cost,0);
    seasons.push(Object.freeze({turn:row.turn,band:state.civic.tax,treasury:after.audit.accounts.find(a=>a.realm===1).closing,stability:state.civic.stability,
     funded:Object.freeze([...state.civic.report.funded]),meals:row.actual,needed:row.needed,tools:row.toolsMade,spentOnImports}));
   }
   return Object.freeze({policy,seasons:Object.freeze(seasons)});
 }));
}

/** Four real closes under current plans, with no speculative player commands after selecting the budget. */
export function forecastFundingYear(bytes       ,target        ){
 requireValid(isChronicle(bytes),'Budget year requires a full Chronicle save.');
 const original=diplomaticCampaign.resume(bytes,eraRules,price);
 const start=original.snapshot().world.era,home=start.world.realms[0] .state,priorities=home.civic.priorities;
 // Keep the same most vulnerable opening towns in both plans. We are measuring their
 // actual outcomes, not guessing which town receives any particular treatment.
 const recoveryTowns=target==='clinic'&&start.progress.technologies.includes('public-health')
  ?home.base.towns.filter(t=>t.health<60&&t.adults+t.youth+t.elders>0)
    .sort((a,b)=>a.health-b.health||a.id-b.id).slice(0,3):[];
 const recoveryTown=recoveryTowns[0];
 requireValid(priorities.includes(target),'Choose one currently prioritized service to compare.');
 const options=[null,target];
 return Object.freeze(options.map((pause,index)=>{
  const p=index===0?original:diplomaticCampaign.resume(bytes,eraRules,price);
  if(pause){const step=p.submit({type:'set-programs',priorities:priorities.filter(x=>x!==pause)});
   requireValid(step.ok,step.ok?'':'Annual funding plan was refused: '+step.reason);}
  const seasons=[];
  for(let i=0;i<4;i++){
   const step=p.submit({type:'advance'});requireValid(step.ok,step.ok?'':'Budget forecast was refused: '+step.reason);
   const s=p.snapshot(),own=s.world.era.world.realms[0] .state,row=s.chronicle.rows.at(-1) ;
   const purchases=s.audit .lots.filter(l=>l.offer.to.realm===1).reduce((n,l)=>n+l.cost,0);
   const t=recoveryTown?own.base.towns.find(x=>x.id===recoveryTown.id):undefined;
   seasons.push(Object.freeze({turn:row.turn,meals:row.actual,needed:row.needed,spent:own.civic.report.spent,purchases,
    funded:Object.freeze([...own.civic.report.funded]),stability:own.civic.stability,cash:s.audit .accounts[0] .closing,
    ...(recoveryTown?{townHealth:t?.health??0,townPopulation:t?t.adults+t.youth+t.elders:0,
      towns:Object.freeze(recoveryTowns.map(opening=>{
        const town=own.base.towns.find(x=>x.id===opening.id);
        return Object.freeze({id:opening.id,health:town?.health??0,
          population:town?town.adults+town.youth+town.elders:0});
      }))}:{})}));
  }
  return Object.freeze({pause,turn:seasons[0] .turn,end:seasons.at(-1) .turn,seasons:Object.freeze(seasons),
   ...(recoveryTown?{observedTown:Object.freeze({id:recoveryTown.id,name:recoveryTown.name,openingHealth:recoveryTown.health}),
    observedTowns:Object.freeze(recoveryTowns.map(t=>Object.freeze({id:t.id,name:t.name,openingHealth:t.health})))}:{})});
 }));
}

/** Exact one-close comparison for a selected road. This does not open a live route. */
export function forecastNewRoad(bytes       ,command  
                                                              
                                                                                                                  
 ){
 requireValid(isChronicle(bytes),'Road preview requires the full Chronicle.');
 const {from,to,good,funding,load}=command;
 requireValid(Number.isSafeInteger(from)&&from>0&&Number.isSafeInteger(to)&&to>0&&from!==to,'Choose two different towns.');
 requireValid(good==='food'||good==='timber'||good==='ore'||good==='tools','Unknown road cargo.');
 requireValid(funding===undefined||funding==='joint','Unknown funding choice.');
 requireValid(load===undefined||
  ((load==='reserve'||load==='food-buffer')&&good==='food')||
  ((load==='tools-surplus'||load==='tools-buffer')&&good==='tools')||
  (load==='workshop-stock'&&good==='timber'),'Unknown load for this cargo.');
 const fresh=()=>diplomaticCampaign.resume(bytes,eraRules,price);
 const road=fresh(),base=road.snapshot().world.era.world.realms[0] .state.base;
 const id=base.nextRouteId;
 const action=road.submit({type:'open-route',from,to,good,...(funding?{funding}:{}),...(load?{load}:{})});
 if(!action.ok)return Object.freeze({available:false         ,reason:action.reason});
 const opened=road.snapshot().world.era.world.realms[0] .state.base.routes.find(r=>r.id===id);
 // Some Chronicle commands remain queued until the close. Use the actual closing road in that case.
 const towns=base.towns;
 const source=towns.find(t=>t.id===from) ;
 const destination=towns.find(t=>t.id===to) ;
 const compare=(p                         ,withRoad        )=>{
  const advanced=p.submit({type:'advance'});
  requireValid(advanced.ok,advanced.ok?'':'Road forecast could not close: '+advanced.reason);
  const snapshot=p.snapshot(),era=snapshot.world.era,own=era.world.realms[0] .state.base;
  const shipment=withRoad?own.routes.find(r=>r.id===id&&r.from===from&&r.to===to&&r.good===good):undefined;
  requireValid(!withRoad||shipment!==undefined,'The planned road was not present at close.');
  const row=snapshot.chronicle.rows.at(-1) ;
  return Object.freeze({withRoad,turn:row.turn,shipped:shipment?.lastShipped??0,timber:shipment?.cost??0,
   capacity:shipment?.capacity??0,meals:row.actual,needed:row.needed,
   fromStorage:own.towns.find(t=>t.id===from) .stocks[good],
   toStorage:own.towns.find(t=>t.id===to) .stocks[good],objective:era.progress.objective});
 };
 const rows=Object.freeze([compare(fresh(),false),compare(road,true)]);
 const cost=opened?.cost??rows[1] .timber,sourceTimber=funding==='joint'?Math.min(cost,source.stocks.timber):cost;
 return Object.freeze({available:true         ,source:source.name,destination:destination.name,good,sourceTimber,
  destinationTimber:cost-sourceTimber,rows});
}

/** Compare one next close with or without withdrawing from a currently active exact player truce.
 * Reuse the full Chronicle, not a forecast of terms after reusing a stale diplomatic basis.
 */
export function forecastTreatyWithdrawal(bytes       ,partner    ,
 resume                                                             =(bytes)=>diplomaticCampaign.resume(bytes,eraRules,price)){
 requireValid(partner===2||partner===3,'Invalid forecast partner.');
 requireValid(isChronicle(bytes),'Treaty withdrawal preview needs a current Chronicle.');
 const live=resume(bytes);
 const relation=(p            )=>p.snapshot().world.era.world.relations.find(r=>r.a===1&&r.b===partner) ;
 const initial=relation(live), world=live.snapshot().world.era.world;
 requireValid(initial.stance==='truce'&&initial.until>world.turn,'This truce is not active.');
 return Object.freeze([false,true].map(withdrawn=>{
  const port=withdrawn?resume(bytes):live;
  if(withdrawn){
   const order=port.submit({type:'withdraw-truce',realm:partner});
   requireValid(order.ok,order.ok?'':'Withdrawal is not available: '+order.reason);
  }
  const trustAfterOrder=relation(port).trust;
  const advance=port.submit({type:'advance'});
  requireValid(advance.ok,advance.ok?'':'Forecast season was refused: '+advance.reason);
  const state=port.snapshot(),row=state.chronicle.rows.at(-1) ,audit=state.audit ;
  const receipts=audit.lots.filter(l=>(l.offer.from.realm===1&&l.offer.to.realm===partner)||
    (l.offer.from.realm===partner&&l.offer.to.realm===1)).map(l=>Object.freeze({
      direction:l.offer.from.realm===1?'sell'         :'buy'         ,good:l.offer.good,quantity:l.units,cost:l.cost,
  }));
  const after=relation(port);
  return Object.freeze({withdrawn,turn:row.turn,trustAfterOrder,trustAfterClose:after.trust,stanceAfterClose:after.stance,
   treasury:audit.accounts.find(a=>a.realm===1) .closing,mealsMet:row.actual,mealsNeeded:row.needed,receipts:Object.freeze(receipts)});
 }));
}
