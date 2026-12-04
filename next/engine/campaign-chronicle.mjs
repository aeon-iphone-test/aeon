import {informationEndings} from '../gameplay/information-score.mjs';
import {informationResearch,informationProblem,researchInformation} from '../gameplay/information-admission.mjs';
import {industrialOperation} from '../gameplay/industrial-sustained-operation.mjs';
import {withOreTrace} from '../gameplay/ore-work-trace.mjs';
const EMERGENCY_FARM_PRIORITY='rival-emergency-farm-priority-v1';
import {permitWorkshopPractice,WORKSHOP_PRACTICE} from './workshop-practice.mjs';
import {TRUCE_DURATION_TURNS} from '../polity-contracts.mjs';
/** Replay one canonical anchor and at most four seasonal command frames; never trust stored achievement counters. */
import {bilateralRivalIntent} from './campaign-rival-bilateral.mjs';
                                                      
import {committedYearRow,industryYear,provisioningYear,domesticInvestmentYear,diversifiedSupplyYear,publicWorksYear} from '../gameplay/era-year-evidence.mjs';
                                                               
import {saveChecksum} from './depth.mjs';
import {MAX_FISCAL_COMMANDS_PER_SEASON,MAX_PROJECT_FISCAL_BYTES} from './audited-fiscal-close.mjs';
                                                                     
import {createCivicDevelopmentNativeCampaign,createPairedCastingNativeCampaign,createGeographicRivalStockCampaign,createOrderedGeographicRivalStockCampaign,createTaxRecoveryMealRecallCampaign,createRivalStockCampaign} from './project-fiscal-campaign.mjs';
import {CONSTRUCTION_ORDER_POLICY} from './construction-timber-order.mjs';
import {checkpointByteLength} from './save-envelope.mjs';
                                                                             
                                                                     
import {isTradePreference} from './trade-preference.mjs';
                                                            
import {array,integer,record,requireValid} from './validation.mjs';
import {relayProblem} from '../gameplay/depth.mjs';
import {TAX_RECOVERY_POLICY} from '../gameplay/rival-economy-tax-recovery.mjs';

import {industrialResearch,submitResearchWithEvidence} from '../gameplay/industrial-admission.mjs';
const carriesIndustrial=f=>f.commands.some(industrialResearch);
const carriesInformation=f=>f.commands.some(informationResearch);
export const CHRONICLE_MAGIC='AEON-NATIVE-CHRONICLE-1\n';
export const GEOGRAPHIC_CHRONICLE_MAGIC='AEON-NATIVE-CHRONICLE-2\n';
export const DIPLOMACY_CHRONICLE_MAGIC='AEON-NATIVE-CHRONICLE-3\n';
const PAIRED='paired-casting-v1';
const FRONTIER='conserved-expeditions-v1';
const RIVAL_HOUSING='rival-domestic-housing-v1';
const REGIONAL_WEATHER='regional-dry-spells-v1';
const RIVAL_WEATHER='regional-dry-spells-rival-recall-v1';
const SPARE_SHIFT='existing-spare-shift-rival-information-v2';
const RIVAL_CLINIC='rival-funded-clinic-v1';
                                                            
                                                                                                                                                                       
const firstPath=(p)=>p==='domestic-investment'||p==='diversified-supply';
const followPath=(p)=>p==='local-resilience';
const mandatePath=firstPath;
// Local resilience: after the choice, four fully fed closes and a timber-supported settled housing project.
const localResilienceYear=publicWorksYear;
function readMandate(v        )        {
 record(v,['stage'],['path','chosenAt','previous','after']);
 if(v.stage==='sandbox'){record(v,['stage']);return Object.freeze({stage:'sandbox'});}
 record(v,['stage','path','chosenAt'],['previous','after']);
 requireValid((v.stage==='active'||v.stage==='finished')&&(firstPath(v.path)||followPath(v.path))&&integer(v.chosenAt,0,1_000_000),'Invalid campaign mandate.');
 const changed=Object.hasOwn(v,'previous');
 let previous                                                       ;
 if(changed){
  const from=v.previous;
  record(from,['path','chosenAt']);
  requireValid(mandatePath(from.path)&&from.path!==v.path&&integer(from.chosenAt,0,(v.chosenAt          )-4),'Invalid former campaign goal.');
  previous=Object.freeze({path:from.path,chosenAt:from.chosenAt          });
 }
 const hasAfter=Object.hasOwn(v,'after');
 requireValid(followPath(v.path)===hasAfter&&(firstPath(v.path)||followPath(v.path)),'Campaign follow-up needs a finished first goal.');
 let after;
 if(hasAfter){const a=v.after;record(a,['path','chosenAt']);requireValid(firstPath(a.path)&&followPath(v.path)&&!changed&&integer(a.chosenAt,0,v.chosenAt-4),'Invalid follow-up goal.');after=Object.freeze({path:a.path,chosenAt:a.chosenAt});}
 return Object.freeze({stage:v.stage,path:v.path,chosenAt:v.chosenAt,...(previous?{previous}:{}),...(after?{after}:{})});
}
const RECALL='isolated-farm-recall-v1';
const IDLE_HOUSING='reuse-idle-housing-v1';
const MAX_FRAMES=4, MAX_INDUSTRIAL_FRAMES=8, MAX_FRAME_BYTES=8192, MAX_INFORMATION_FRAMES=16, MAX_HEADER_BYTES=17*MAX_FRAME_BYTES+2048;
const MAX_ANCHOR_BYTES=MAX_PROJECT_FISCAL_BYTES;
export const MAX_CHRONICLE_BYTES=CHRONICLE_MAGIC.length+10+MAX_HEADER_BYTES+MAX_ANCHOR_BYTES;
const digest=(v       )=>saveChecksum(new TextEncoder().encode(v));
                                                                                                                                                                                    
                                                         
                                         
const refuse=(reason       )=>Object.freeze({ok:false         ,reason});

function wireFrame(value        ,pairAllowed=false,allowHold=pairAllowed,relayAllowed=false,pairedAllowed=false,dispatchAllowed=false)      {
 const pair=pairAllowed&&value!==null&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,'pair');
 // The relay key exists only in the opt-in relay profile and only while a relay is committed for the season.
 const relay=relayAllowed&&value!==null&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,'relay');
 const dispatch=dispatchAllowed&&value!==null&&typeof value==='object'&&Object.hasOwn(value,'toolDispatch');
 requireValid(!dispatch||integer((value                          ).toolDispatch,1),'Invalid archived tools road.');
 const harvest=dispatchAllowed&&value!==null&&typeof value==='object'&&Object.hasOwn(value,'harvestTown');
 requireValid(!harvest||(integer((value                         ).harvestTown,1,10000)&&!dispatch&&!pair&&!relay&&!Object.hasOwn(value,'pairedTown')),'Invalid archived tool harvest.');
 const cast=pairedAllowed&&value!==null&&typeof value==='object'&&Object.hasOwn(value,'pairedTown');
 record(value,['preference','commands',...(pair?['pair']:[]),...(relay?['relay']:[]),...(cast?['pairedTown']:[]),...(dispatch?['toolDispatch']:[]),...(harvest?['harvestTown']:[])]);
 requireValid(!dispatch||(!pair&&!relay),'Archived tools dispatch requires a normal close.');
 requireValid(!cast||integer((value                        ).pairedTown,1,10000),'Invalid archived casting town.');
 requireValid(!relay||integer((value                   ).relay,1),'Invalid relay route.');
 requireValid(!pair||value.pair===true,'Invalid rival continuation marker.');
 requireValid(isTradePreference(value.preference,allowHold),'Unknown chronicle preference.');
 array(value.commands,MAX_FISCAL_COMMANDS_PER_SEASON);
 for(const c of value.commands){
  requireValid(c&&typeof c==='object'&&'type' in c&&typeof c.type==='string'&&c.type!=='advance'&&c.type!=='advance-paired-casting'&&c.type!=='advance-tool-dispatch'&&c.type!=='advance-tool-harvest'&&c.type!=='advance-industrial-freight',
    'A chronicle frame contains an invalid or nested advance command.');
 }
 const text=JSON.stringify(value);
 checkpointByteLength(text,0,text.length,MAX_FRAME_BYTES);
 return Object.freeze({preference:value.preference,commands:Object.freeze(value.commands                          ),...(pair?{pair:true         }:{}),...(relay?{relay:(value                  ).relay}:{}),...(cast?{pairedTown:(value                       ).pairedTown}:{}),...(dispatch?{toolDispatch:(value                         ).toolDispatch}:{}),...(harvest?{harvestTown:(value                        ).harvestTown}:{})});
}
// A recorded build counted only after the native transaction accepts it, including during replay.
const builds=(frame      )=>frame.commands.flatMap(c=>c.type==='build-tool-housing'?[c.town]:[]);
const ordinaryHousing=(frame      )=>frame.commands.flatMap(c=>c.type==='build-housing'?[c.town]:[]);
// Evidence derives from accepted closes, never from pending commands, a raw save claim, or the player realm's stock.
function settledRivalEvidence(p     ){
 const {world,audit,projects}=p.snapshot(),season=world.era.world.turn;
 const actors=world.era.world.realms.filter(r=>r.id!==1).map(r=>Object.freeze({
  id:r.id,
  workshopBalance:Object.freeze({tools:r.state.base.ledger.produced.tools,ore:r.state.base.ledger.consumed.ore,timber:r.state.base.ledger.consumed.timber}),
  domestic:Object.freeze(r.state.base.routes.map(route=>Object.freeze({from:route.from,to:route.to,good:route.good}))),
  technologies:Object.freeze([...world.rivals.find(q=>q.id===r.id) .progress.technologies]),
  towns:Object.freeze(r.state.base.towns.map(t=>Object.freeze({id:t.id,hungry:t.warnings.includes('hunger'),housing:t.housing,name:t.name,tools:t.stocks.tools,timber:t.stocks.timber,ore:t.stocks.ore}))),
 }));
 const multi=audit&&'lots' in audit&&audit.turn===season?audit:null;
 // Copy authoritative lot and paired receipt records without inventing a trade delta.
 const market=multi?Object.freeze({
  turn:season,
  accounts:Object.freeze(multi.accounts.map(a=>Object.freeze({
   ...a,settlements:Object.freeze(a.settlements.map(receipt=>Object.freeze({...receipt}))),
  }))),
  lots:Object.freeze(multi.lots.map(l=>Object.freeze({
   ...l,offer:Object.freeze({...l.offer,from:Object.freeze({...l.offer.from}),to:Object.freeze({...l.offer.to})}),
  }))),
 }):null;
 return Object.freeze({season,actors:Object.freeze(actors),market,projects:Object.freeze(projects.map(p=>Object.freeze({realm:p.realm,town:p.town})))});
}
                                                           

function replay(p,frame,advance,prior=[]){return withOreTrace(()=>replayTraced(p,frame,advance,prior));}
function replayTraced(p,frame,advance,prior=[]){
 const preference=p.selectTradePreference(frame.preference);
 requireValid(preference.ok,'The chronicle trade preference was refused.');
 for(const next of frame.commands){
  if(informationResearch(next))requireValid(frame.commands.indexOf(next)===0&&!frame.relay,'Information research must be the first order.');
  const r=informationResearch(next)?researchInformation(p,next,prior,industrialOperation):submitResearchWithEvidence(p,next,prior);requireValid(r.ok,r.ok?'':'Chronicle refused replay command: '+r.reason);
 }
 if(!advance)return;
 const before=p.snapshot().world;
 const close=p.submit(frame.harvestTown!==undefined?{type:'advance',harvestTown:frame.harvestTown}         :frame.toolDispatch!==undefined?{type:'advance',toolDispatch:frame.toolDispatch}         :frame.relay===undefined?{type:'advance'}:{type:'advance',relay:frame.relay},frame.pair,frame.pairedTown);
 requireValid(close.ok,close.ok?'':'Chronicle refused replay advance: '+close.reason);
 const towns=builds(frame);return committedYearRow(before,p.snapshot().world,towns.length,towns,ordinaryHousing(frame));
}

function buildChronicle(industry                    ,payment                    ,geographicNewGames        ,autonomousDiplomacy        ,reuseIdleRivalAction        ,conserveFrontier        ,recallMeals        ,relay        ,taxProfile=false,orders=false,pairedProfile=false,emergencyFarmPriorityProfile=false,spareShiftProfile=false){
 const original=createRivalStockCampaign(industry,payment),geographic=createGeographicRivalStockCampaign(industry,payment),
   housing=createGeographicRivalStockCampaign(industry,payment,true),frontier=createGeographicRivalStockCampaign(industry,payment,true,true),
   mealRecall=createGeographicRivalStockCampaign(industry,payment,true,true,true),
   taxRecall=taxProfile?createTaxRecoveryMealRecallCampaign(industry,payment):undefined;
 requireValid(!orders||(autonomousDiplomacy&&reuseIdleRivalAction&&conserveFrontier&&recallMeals&&!relay&&!taxProfile),'Construction orders use the standalone modern profile.');
 const orderedMealRecall=orders?createOrderedGeographicRivalStockCampaign(industry,payment,true,true,true):null;
 const casting=pairedProfile?createPairedCastingNativeCampaign(industry,payment):undefined;
 const civic=orders&&pairedProfile?createCivicDevelopmentNativeCampaign(industry,payment):undefined;
 function open(port     ,anchor       ,seasonFrames        ,rows          ,rivalFrames                ,pending      ,
     progression            ,price                 ,factory        ,marker       ,idleHousing=false,expeditions=false,recall=false,relay=false,taxPolicy=false,rivalHousingFrom        ,mandate         ,weatherFrom        ,rivalWeatherRecall=false,rivalClinicFrom        ,workshopPractice=false,workshopHeadroomFrom        ,workshopStockHeadroom=false,emergencyFarmPriorityFrom,industrialEnding,informationEnding,existingSpareShiftFrom){
  const diplomatic=marker===DIPLOMACY_CHRONICLE_MAGIC;
  let operatingRows=rows.slice(-8);
  rows=rows.slice(-MAX_FRAMES);
  const mandateView=()=>{
   if(!mandate||mandate.stage==='sandbox')return mandate;
   const turn=port.snapshot().world.era.world.turn;
   const ready=rows.length===4&&rows[0] .turn>mandate.chosenAt&&rows.at(-1) .turn===turn&&
    (mandate.path==='domestic-investment'?domesticInvestmentYear(rows)!==null:mandate.path==='local-resilience'?localResilienceYear(rows)!==null:diversifiedSupplyYear(rows,rivalFrames)!==null);
   return Object.freeze({...mandate,ready});
  };
  const canFinishMandate=()=>{
   if(mandate?.stage!=='active'||pending.commands.length!==0)return false;
   const view=mandateView();
   return !!view&&'ready' in view&&view.ready;
  };
  const canRecharterMandate=()=>{
   if(mandate?.stage!=='active'||mandate.previous||mandate.after||pending.commands.length!==0||pending.relay!==undefined||canFinishMandate())return false;
   const at=port.snapshot().world.era.world.turn;
   return rows.length===4&&rows[0] .turn>mandate.chosenAt&&rows.at(-1) .turn===at;
  };
  const unclosed=()=>pending.commands.length>0||pending.relay!==undefined||pending.pairedTown!==undefined||
    pending.toolDispatch!==undefined||pending.harvestTown!==undefined;
  const provesIndustrialChapter=()=>{
   const era=port.snapshot().world.era;
   return era.progress.era==='industrial'&&!unclosed()&&industrialOperation(operatingRows,era.world.turn).complete;
  };
  if(industrialEnding!==undefined){
   requireValid(industrialEnding==='finished'||industrialEnding==='sandbox','Unknown Industrial chapter state.');
   requireValid(port.snapshot().world.era.progress.era==='industrial','Industrial chapter markers require the Industrial era.');
   if(industrialEnding==='finished')requireValid(provesIndustrialChapter(),'A finished Industrial chapter needs eight qualifying committed seasons.');
  }
  const endings=()=>informationEndings({world:port.snapshot().world,chronicle:{rows}});
  const informationLocked=()=>informationEnding!==undefined&&informationEnding!=='sandbox';
  if(informationEnding!==undefined){
   requireValid(port.snapshot().world.era.progress.era==='information','A completed campaign requires Information.');
   requireValid(['manufacturing','resilience','sandbox'].includes(informationEnding),'Unknown campaign ending.');
   if(informationLocked())requireValid(!unclosed()&&endings().includes(informationEnding),'A completed campaign needs replayed qualifying closes.');
  }
  let rollingAnchor          =null;
  let current=project();
  if(mandate){
   requireValid(orders&&pairedProfile&&port.snapshot().world.era.progress.objective==='achieved','A campaign mandate requires Commonwealth.');
   requireValid(mandate.stage==='sandbox'||mandate.chosenAt<=port.snapshot().world.era.world.turn,'Campaign mandate begins in the future.');
   if(mandate.stage==='finished')requireValid(mandateView()?.stage==='finished'&&'ready' in mandateView() &&
     (mandateView()                   ).ready&&pending.commands.length===0,'A finished mandate needs exact committed proof.');
  }
  // Read-only view of the committed food relay for this season (relay profile only); no bytes are added.
  function foodRelayView(){
   if(pending.relay===undefined)return null;
   const base=port.snapshot().world.era.world.realms[0] .state.base;
   const road=base.routes.find((r            )=>r.id===pending.relay);
   return Object.freeze({route:pending.relay,from:road?.from??null,to:road?.to??null});
  }
  function project(){
   const snap=port.snapshot(),{turn,relations}=snap.world.era.world;
   const rivalRenewal=seasonFrames.at(-1)?.pair===true&&relations.some(r=>r.a===2&&r.b===3&&
    r.stance==='truce'&&r.until===turn-1+TRUCE_DURATION_TURNS);
   return Object.freeze({...snap,chronicle:Object.freeze({migrationPolicy:(marker===GEOGRAPHIC_CHRONICLE_MAGIC||diplomatic)?'geographic':'canonical',
    ...(relay?{foodRelay:foodRelayView()}:{}),
   ...(workshopHeadroomFrom!==undefined&&turn>=workshopHeadroomFrom?{workshopHeadroom:true}:{}),...(workshopPractice?{workshopPractice:true}:{}),...(mandate?{mandate:mandateView()}:{}),...(weatherFrom===undefined?{}:{weatherFrom}),...(canFinishMandate()?{mandateCanFinish:true}:{}),...(mandate?.stage==='finished'&&!mandate.after&&firstPath(mandate.path)?{mandateCanFollowUp:true}:{}),...(canRecharterMandate()?{mandateCanRecharter:true}:{}),
   ...(snap.world.era.progress.era==='industrial'?{industrialOperation:industrialOperation(operatingRows,turn)}:{}),
   ...(industrialEnding?{industrialEnding}:{}),
   ...(informationEnding?{informationEnding}:{}),
   ...(!informationEnding&&!unclosed()?{informationEndings:Object.freeze(endings())}:{}),
   ...(!industrialEnding&&snap.world.era.progress.era==='industrial'?{informationProblem:informationProblem(snap.world.era,{industrialOperation:industrialOperation(operatingRows,turn),rows:operatingRows},{unclosed:unclosed()})??null}:{}),
   ...(industrialEnding===undefined&&mandate?.stage!=='finished'&&provesIndustrialChapter()?{industrialCanFinish:true}:{}),
   rows:Object.freeze([...rows]),provisioned:provisioningYear(rows),industrial:industryYear(rows),domesticInvestment:domesticInvestmentYear(rows),publicWorks:publicWorksYear(rows),
    diversifiedSupply:diplomatic?diversifiedSupplyYear(rows,rivalFrames):null,rivalRenewal,expeditions,paidV3:diplomatic})});
  }
  // A committed relay needs its road and at least one competing food road from the same origin.
  function guardRelayTopology(command    ){
   const base=port.snapshot().world.era.world.realms[0] .state.base;
   const relayId=pending.relay          ;
   const route=command.route;
   requireValid(route!==relayId,'The committed food relay names this road; cancel the relay first.');
   const origin=base.routes.find((r    )=>r.id===relayId)?.from;
   const competitors=base.routes.filter((r    )=>r.id!==relayId&&r.good==='food'&&r.from===origin);
   requireValid(!(competitors.length===1&&competitors[0].id===route),
    'That would leave the committed food relay without a competitor; cancel the relay first.');
  }
  function frame(){return wireFrame({preference:port.snapshot().preference,commands:pending.commands,...(pending.relay===undefined?{}:{relay:pending.relay})},false,diplomatic,relay);}
  function checkpoint(){
    const head=JSON.stringify({frames:seasonFrames,pending:frame(),end:digest(port.checkpoint()),...(existingSpareShiftFrom===undefined?{}:{existingSpareShift:{id:SPARE_SHIFT,from:existingSpareShiftFrom}}),...(emergencyFarmPriorityFrom===undefined?{}:{emergencyFarmPriority:{id:EMERGENCY_FARM_PRIORITY,from:emergencyFarmPriorityFrom}}),...(idleHousing?{housingPolicy:IDLE_HOUSING}:{}),...(expeditions?{frontierPolicy:FRONTIER}:{}),...(recall?{foodPolicy:RECALL}:{}),...(taxPolicy?{taxPolicy:TAX_RECOVERY_POLICY}:{}),...(orders?{constructionOrderPolicy:CONSTRUCTION_ORDER_POLICY}:{}),...(pairedProfile?{pairedCastingPolicy:PAIRED}:{}),...(orders&&pairedProfile?{civicDevelopment:'civic-freight-scheduling-v1'}:{}),...(rivalHousingFrom===undefined?{}:{rivalHousing:{policy:RIVAL_HOUSING,from:rivalHousingFrom}}),...(mandate?{mandate}:{}),...(industrialEnding?{industrialEnding}:{}),...(informationEnding?{informationEnding}:{}),...(rivalClinicFrom===undefined?{}:{rivalClinic:{policy:RIVAL_CLINIC,from:rivalClinicFrom}}),...(workshopPractice?{workshopPractice:WORKSHOP_PRACTICE}:{}),...(workshopHeadroomFrom===undefined?{}:{workshopHeadroom:{policy:workshopStockHeadroom?'ordinary-workshop-headroom-v2':'ordinary-workshop-headroom-v1',from:workshopHeadroomFrom}}),...(weatherFrom===undefined?{}:{weather:{policy:rivalWeatherRecall?RIVAL_WEATHER:REGIONAL_WEATHER,from:weatherFrom}})});
    checkpointByteLength(head,0,head.length,MAX_HEADER_BYTES);
    const body=head+'\n'+anchor;
    return marker+digest(body)+'\n'+body;
  }
  const evidence=()=>Object.freeze([...rivalFrames]);
  const rivalPair=()=>diplomatic&&bilateralRivalIntent({snapshot:()=>current,settledRivalFrames:evidence})?true         :undefined;

  return Object.freeze({
   snapshot:()=>current,
   ...(orders?{constructionOrder:()=>(port                                            ).constructionOrder()}:{}),
   forecastInput:()=>diplomatic?checkpoint():port.checkpoint(),
   forecastBasis:()=>Object.freeze({anchor:port.checkpoint(),pair:rivalPair(),idleHousing,expeditions,recall}),
   settledRivalFrames:evidence,
   releaseRollingAnchor(){rollingAnchor=null;},
   checkpoint,
   selectTradePreference(value        ){
    if(mandate?.stage==='finished')return refuse('The campaign goal is complete. Continue as sandbox first.');
    if(informationLocked())return refuse('The campaign is complete. Continue as sandbox first.');
    if(industrialEnding==='finished')return refuse('The Industrial chapter is complete. Continue as sandbox first.');
    if(!isTradePreference(value,diplomatic))return refuse('Unknown trade preference.');
    try{wireFrame({preference:value,commands:pending.commands},false,diplomatic);}catch(e){return refuse((e         ).message);}
    const result=port.selectTradePreference(value);
    if(!result.ok)return result;
    current=project();
    return Object.freeze({ok:true         ,state:current});
   },
   submit(command                                                                                                                                                                                                 ){
    const type=command&&Object.getOwnPropertyDescriptor(command,'type')?.value;
    try{
     if(type==='finish-information-campaign'||type==='continue-information-sandbox'){
      const finish=type==='finish-information-campaign';
      record(command,finish?['type','path','turn']:['type','turn']);
      requireValid(command.turn===port.snapshot().world.era.world.turn,'Choose an action in the current season.');
      if(finish){
       requireValid(!unclosed()&&informationEnding===undefined&&endings().includes(command.path),'Finish after four qualifying Information seasons with no pending orders.');
       informationEnding=command.path;
      }else{
       requireValid(informationLocked(),'Finish the campaign before continuing.');
       informationEnding='sandbox';
      }
      current=project();return Object.freeze({ok:true,state:current});
     }
     if(informationLocked())return refuse('The campaign is complete. Continue as sandbox first.');
     if(type==='finish-industrial-chapter'||type==='continue-industrial-sandbox'){
      record(command,['type','turn']);
      requireValid(command.turn===port.snapshot().world.era.world.turn,'Choose an action in the current season.');
      if(type==='finish-industrial-chapter'){
       requireValid(industrialEnding===undefined&&mandate?.stage!=='finished'&&provesIndustrialChapter(),
         'Finish with eight qualifying seasons and no unclosed orders.');
       industrialEnding='finished';
      }else{
       requireValid(industrialEnding==='finished','Finish the Industrial chapter before continuing.');
       industrialEnding='sandbox';
      }
      current=project();return Object.freeze({ok:true,state:current});
     }
     if(industrialEnding==='finished')return refuse('The Industrial chapter is complete. Continue as sandbox first.');
     if(type==='choose-campaign-mandate'||type==='finish-campaign-mandate'||type==='continue-campaign-sandbox'||type==='recharter-campaign-mandate'){
      requireValid(orders&&pairedProfile&&port.snapshot().world.era.progress.objective==='achieved','Reach Commonwealth before choosing a campaign goal.');
      const at=port.snapshot().world.era.world.turn;
      record(command,type==='choose-campaign-mandate'||type==='recharter-campaign-mandate'?['type','path','turn']:['type','turn']);
      requireValid((command                  ).turn===at,'Choose an action in the current season.');
      if(type==='choose-campaign-mandate'){
       const path=(command                  ).path;
       if(mandate?.stage==='finished'&&!mandate.after&&firstPath(mandate.path)){
        requireValid(followPath(path),'Choose a follow-up goal after the finished first goal.');
        mandate=Object.freeze({stage:'active',path,chosenAt:at,after:Object.freeze({path:mandate.path,chosenAt:mandate.chosenAt})});
       }else{
        requireValid(!mandate&&firstPath(path),'Choose one new campaign goal.');
        mandate=Object.freeze({stage:'active',path,chosenAt:at});
       }
      }else if(type==='recharter-campaign-mandate'){
       const path=(command                  ).path;
       requireValid(canRecharterMandate()&&mandate?.stage==='active'&&mandatePath(path)&&path!==mandate.path,
         'You can change an unfinished goal once, after four closed seasons and with no unclosed orders.');
       mandate=Object.freeze({stage:'active',path,chosenAt:at,previous:Object.freeze({path:mandate.path,chosenAt:mandate.chosenAt})});
      }else if(type==='finish-campaign-mandate'){
       requireValid(canFinishMandate(),
         'The selected goal needs four qualifying seasons after choice and no unclosed commands.');
       requireValid(mandate?.stage==='active','No active campaign goal.');
       mandate=Object.freeze({...mandate,stage:'finished'});
      }else{
       requireValid(mandate?.stage==='finished','Finish the campaign goal before continuing.');
       mandate=Object.freeze({stage:'sandbox'});
      }
      current=project();return Object.freeze({ok:true         ,state:current});
     }
     if(mandate?.stage==='finished')return refuse('The campaign goal is complete. Continue as sandbox first.');
     if(!(orders&&pairedProfile)&&type==='research'&&(command                  ).tech==='freight-scheduling')return refuse('This campaign does not support Freight Scheduling.');
     if(!(orders&&pairedProfile)&&type==='research'&&(command                  ).tech==='field-tools')return refuse('This campaign does not support Field Tools.');
     if(!(orders&&pairedProfile)&&type==='research'&&(command                  ).tech==='workbench-plans')return refuse('This campaign does not support Workbench Plans.');
     if(!pairedProfile&&type==='research'&&(command                  ).tech==='paired-casting')return refuse('This campaign does not support Paired Casting.');
     const combined=type==='advance-industrial-freight';
     if(combined)requireValid(orders&&pairedProfile&&port.snapshot().world.era.progress.technologies.includes('industrial-logistics'),
       'Research Industrial Logistics first.');
     if(combined||type==='advance'||pairedProfile&&type==='advance-paired-casting'||orders&&pairedProfile&&(type==='advance-tool-dispatch'||type==='advance-tool-harvest')){
      // The public advance is exactly {type}; a food relay enters only through its own admitted command.
      record(command,combined?['type','town','route','turn']:type==='advance'?['type']:type==='advance-tool-dispatch'?['type','route']:type==='advance-tool-harvest'?['type','town','turn']:['type','town']);
      const harvestTown=type==='advance-tool-harvest'?(command                 ).town:undefined;
      if(type==='advance-tool-harvest')requireValid(integer(harvestTown,1,10000)&&(command                 ).turn===port.snapshot().world.era.world.turn,'Choose a farm in the current season.');
      const toolDispatch=combined||type==='advance-tool-dispatch'?(command                  ).route:undefined;
      requireValid(type!=='advance-tool-dispatch'||integer(toolDispatch,1),'Choose a valid tools road.');
      const pairedTown=combined||type==='advance-paired-casting'?(command                 ).town:undefined;
      if(combined)requireValid(command.turn===port.snapshot().world.era.world.turn&&integer(toolDispatch,1)&&
        integer(pairedTown,1,10000),'Choose a current paired workshop and tools road.');
      if(type==='advance-paired-casting')requireValid(integer(pairedTown,1,10000),'Invalid Paired Casting town.');
      const signal=rivalPair();
      requireValid(harvestTown===undefined||(!signal&&pending.relay===undefined),'Tool harvest requires its own normal close.');
      requireValid(toolDispatch===undefined||!signal,'Tools dispatch requires a normal close; a rival renewal is due.');
      if(relay&&pending.relay!==undefined){
       requireValid(!signal,'A committed food relay cannot settle in a rival renewal season; cancel the relay to advance.');
       const base=port.snapshot().world.era.world.realms[0] .state.base;
       const problem=relayProblem(base,pending.relay);
       requireValid(problem===null,'The committed food relay no longer applies: '+problem+' Cancel it to advance.');
      }
      const nextFrame=wireFrame({...frame(),...(signal?{pair:true}:{}),...(pairedTown===undefined?{}:{pairedTown}),...(toolDispatch===undefined?{}:{toolDispatch}),...(harvestTown===undefined?{}:{harvestTown})},diplomatic,diplomatic,relay,pairedProfile,orders&&pairedProfile);
      let nextAnchor=anchor, nextRolling          =null;
      const protectedIndex=seasonFrames.findIndex(carriesIndustrial);
      const hold=protectedIndex>=0||carriesIndustrial(nextFrame);
      const infoIndex=seasonFrames.findIndex(carriesInformation);
      const keepInfo=infoIndex>=0||carriesInformation(nextFrame);
      let drop=0;
      if(keepInfo){
       if(seasonFrames.length===MAX_INFORMATION_FRAMES){
        requireValid(infoIndex>=8,'Invalid Information evidence window.');
        drop=infoIndex+1;
       }
      }else if(hold){
       // Keep all preceding proof frames and the research event together until one atomic fold.
       if(seasonFrames.length===MAX_INDUSTRIAL_FRAMES){
        requireValid(protectedIndex===MAX_FRAMES,'Invalid Industrial evidence window.');
        drop=protectedIndex+1;
       }
      }else if(seasonFrames.length>=(port.snapshot().world.era.progress.era==='industrial'?8:MAX_FRAMES))drop=1;
      if(drop){
       const oldest=rollingAnchor??factory.resume(anchor,progression,price),proof=[];
       rollingAnchor=null; // Refusal cannot leave a progressed anchor cached.
       for(const f of seasonFrames.slice(0,drop))proof.push(replay(oldest,f,true,proof));
       nextAnchor=oldest.checkpoint();
       nextRolling=oldest;
      }
      const before=port.snapshot().world;
      const {result,observed}=withOreTrace(()=>{
      const result=port.submit(nextFrame.harvestTown!==undefined?{type:'advance',harvestTown:nextFrame.harvestTown}         :nextFrame.toolDispatch!==undefined?{type:'advance',toolDispatch:nextFrame.toolDispatch}         :nextFrame.relay===undefined?{type:'advance'}:{type:'advance',relay:nextFrame.relay},nextFrame.pair,nextFrame.pairedTown);
      if(!result.ok)return {result};
      const towns=builds(nextFrame);
      const observed=committedYearRow(before,port.snapshot().world,towns.length,towns,ordinaryHousing(nextFrame));
      return {result,observed};});
      if(!result.ok)return result;
      anchor=nextAnchor;
      rollingAnchor=nextRolling;
      seasonFrames=[...seasonFrames.slice(drop),nextFrame];
      rows=[...rows,observed].slice(-MAX_FRAMES);
      operatingRows=[...operatingRows,observed].slice(-seasonFrames.length).slice(-8);
      rivalFrames=[...rivalFrames,settledRivalEvidence(port)].slice(-MAX_FRAMES);
      pending=wireFrame({preference:port.snapshot().preference,commands:[]},false,diplomatic,relay);
     }else if(relay&&type==='relay-food-road'){
      // Admission before any record: one relay per season, and only a food road that competes at its origin.
      record(command,['type','route']);
      const route=(command                   ).route;
      requireValid(integer(route,1),'Invalid relay route.');
      requireValid(pending.relay===undefined,'One food relay may be committed per season.');
      requireValid(!rivalPair(),'A food relay cannot be committed in a rival renewal season.');
      const problem=relayProblem(port.snapshot().world.era.world.realms[0] .state.base,route          );
      requireValid(problem===null,problem??'Relay refused.');
      pending=wireFrame({preference:port.snapshot().preference,commands:pending.commands,relay:route},false,diplomatic,true);
     }else if(relay&&type==='cancel-food-relay'){
      record(command,['type']);
      requireValid(pending.relay!==undefined,'No food relay is committed.');
      pending=wireFrame({preference:port.snapshot().preference,commands:pending.commands},false,diplomatic,true);
     }else{
      if(relay&&pending.relay!==undefined&&(type==='close-route'||type==='reuse-reserve-road'||type==='reuse-workshop-road'))guardRelayTopology(command);
      const original=JSON.stringify(command);
      checkpointByteLength(original,0,original.length,MAX_FRAME_BYTES);
      const value=JSON.parse(original);
      const next=wireFrame({preference:port.snapshot().preference,commands:[...pending.commands,value],...(pending.relay===undefined?{}:{relay:pending.relay})},false,diplomatic,relay);
      if(informationResearch(value))requireValid(orders&&pairedProfile&&!industrialEnding&&!unclosed(),'Start Information research with no other orders in an unfinished campaign.');
      const result=informationResearch(value)?researchInformation(port,value,operatingRows,industrialOperation):submitResearchWithEvidence(port,value,rows);
      if(!result.ok)return result;
      pending=next;
     }
     current=project();
     return Object.freeze({ok:true         ,state:current});
    }catch(e){return refuse(e instanceof Error?e.message:'Chronicle could not commit the command.');}
   }
  });
 }
 return Object.freeze({
  newGame(seed       ,progression            ,price                 ){
   const idleHousing=autonomousDiplomacy&&reuseIdleRivalAction;
   const expeditions=idleHousing&&conserveFrontier;
   const recall=expeditions&&recallMeals;
   const factory=orders&&pairedProfile?civic :pairedProfile?casting :orders?orderedMealRecall :taxProfile?taxRecall :recall?mealRecall:expeditions?frontier:idleHousing?housing:geographicNewGames||autonomousDiplomacy?geographic:original,marker=autonomousDiplomacy?DIPLOMACY_CHRONICLE_MAGIC:geographicNewGames?GEOGRAPHIC_CHRONICLE_MAGIC:CHRONICLE_MAGIC;
   const from=orders&&pairedProfile?0:undefined;const weatherFrom=orders&&pairedProfile?40:undefined;
   const emergencyFarmPriorityFrom=emergencyFarmPriorityProfile?0:undefined;
   const existingSpareShiftFrom=spareShiftProfile?0:undefined;
   const active=from===undefined?factory:createCivicDevelopmentNativeCampaign(industry,payment,from,weatherFrom,true,0,0,true,emergencyFarmPriorityFrom,existingSpareShiftFrom);
   const practice=orders&&pairedProfile, rules=practice?permitWorkshopPractice(progression):progression;
   const p=active.newGame(seed,rules,price);
   return open(p,p.checkpoint(),[],[],[],wireFrame({preference:p.snapshot().preference,commands:[]},false,false,relay),rules,price,active,marker,idleHousing,expeditions,recall,relay,taxProfile,from,undefined,weatherFrom,true,0,practice,0,true,emergencyFarmPriorityFrom,undefined,undefined,existingSpareShiftFrom);
  },
  resume(bytes       ,progression            ,price                 ){
   requireValid(typeof bytes==='string'&&(bytes.startsWith(CHRONICLE_MAGIC)||bytes.startsWith(GEOGRAPHIC_CHRONICLE_MAGIC)||bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC)),'Not a chronicle save.');
   const diplomatic=bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC),isNew=diplomatic||bytes.startsWith(GEOGRAPHIC_CHRONICLE_MAGIC),marker=diplomatic?DIPLOMACY_CHRONICLE_MAGIC:isNew?GEOGRAPHIC_CHRONICLE_MAGIC:CHRONICLE_MAGIC;
   checkpointByteLength(bytes,0,bytes.length,MAX_CHRONICLE_BYTES);
   const offset=marker.length, start=offset+9, end=bytes.indexOf('\n',start);
   requireValid(bytes[offset+8]==='\n'&&end>start&&end-start<=MAX_HEADER_BYTES,'Invalid chronicle header.');
   const body=bytes.slice(start),anchor=bytes.slice(end+1);
   requireValid(digest(body)===bytes.slice(offset,offset+8),'Chronicle checksum mismatch.');
   checkpointByteLength(anchor,0,anchor.length,MAX_ANCHOR_BYTES);
   const input        =JSON.parse(bytes.slice(start,end));
   const idleHousing=diplomatic&&input!==null&&typeof input==='object'&&Object.prototype.hasOwnProperty.call(input,'housingPolicy');
   const expeditions=idleHousing&&input!==null&&typeof input==='object'&&Object.prototype.hasOwnProperty.call(input,'frontierPolicy');
   const recall=expeditions&&Object.prototype.hasOwnProperty.call(input,'foodPolicy');
   const taxRecord=taxProfile&&Object.prototype.hasOwnProperty.call(input,'taxPolicy');
  const marked=orders&&pairedProfile&&Object.hasOwn(input          ,'rivalHousing');
  const hasMandate=orders&&pairedProfile&&Object.hasOwn(input          ,'mandate');
  const hasWeather=orders&&pairedProfile&&Object.hasOwn(input          ,'weather');
  const hasClinic=orders&&pairedProfile&&Object.hasOwn(input          ,'rivalClinic');
  const practice=orders&&pairedProfile&&Object.hasOwn(input          ,'workshopPractice');
  const hasHeadroom=orders&&pairedProfile&&Object.hasOwn(input          ,'workshopHeadroom');
  const hasEmergencyFarmPriority=emergencyFarmPriorityProfile&&Object.hasOwn(input,'emergencyFarmPriority');
  let emergencyFarmPriorityFrom;
  if(hasEmergencyFarmPriority){const x=input.emergencyFarmPriority;record(x,['id','from']);requireValid(x.id===EMERGENCY_FARM_PRIORITY&&integer(x.from,0,1_000_000),'Unknown emergency farm priority policy.');emergencyFarmPriorityFrom=x.from;}
  let existingSpareShiftFrom;
  if(spareShiftProfile){requireValid(Object.hasOwn(input,'existingSpareShift'),'Missing existing spare shift policy.');const x=input.existingSpareShift;record(x,['id','from']);requireValid(x.id===SPARE_SHIFT&&integer(x.from,0,1_000_000),'Unknown existing spare shift policy.');existingSpareShiftFrom=x.from;}
  const hasIndustrialEnding=orders&&pairedProfile&&Object.hasOwn(input,'industrialEnding');
  const hasInformationEnding=orders&&pairedProfile&&Object.hasOwn(input,'informationEnding');
  record(input,['frames','pending','end',...(existingSpareShiftFrom===undefined?[]:['existingSpareShift']),...(hasIndustrialEnding?['industrialEnding']:[]),...(hasInformationEnding?['informationEnding']:[]),...(hasEmergencyFarmPriority?['emergencyFarmPriority']:[]),...(hasHeadroom?['workshopHeadroom']:[]),...(practice?['workshopPractice']:[]),...(hasClinic?['rivalClinic']:[]),...(hasWeather?['weather']:[]),...(hasMandate?['mandate']:[]),...(marked?['rivalHousing']:[]),...(idleHousing?['housingPolicy']:[]),...(expeditions?['frontierPolicy']:[]),...(recall?['foodPolicy']:[]),...(taxRecord?['taxPolicy']:[]),...(pairedProfile?['pairedCastingPolicy']:[]),...(orders?['constructionOrderPolicy']:[]),...(orders&&pairedProfile?['civicDevelopment']:[])]);
  requireValid(!pairedProfile||(diplomatic&&idleHousing&&expeditions&&recall&&input.pairedCastingPolicy===PAIRED),'Unsupported Paired Casting campaign.');
  requireValid(!(orders&&pairedProfile)||input.civicDevelopment==='civic-freight-scheduling-v1','Unsupported civic development campaign.');
  requireValid(!taxRecord||input.taxPolicy===TAX_RECOVERY_POLICY,'Unknown Chronicle tax policy.');
  requireValid(!taxProfile||(diplomatic&&idleHousing&&expeditions&&recall),'The tax profile needs its meal-recall envelope.');
   requireValid(!idleHousing||input.housingPolicy===IDLE_HOUSING,'Unknown Chronicle housing policy.');
   requireValid(!expeditions||input.frontierPolicy===FRONTIER,'Unknown Chronicle frontier policy.');
   requireValid(!recall||input.foodPolicy===RECALL,'Unknown Chronicle food policy.');
   requireValid(!orders||(diplomatic&&idleHousing&&expeditions&&recall&&input.constructionOrderPolicy===CONSTRUCTION_ORDER_POLICY),'Unsupported construction order chronicle.');
   const factory=orders&&pairedProfile?civic :pairedProfile?casting :orders?orderedMealRecall :taxProfile?taxRecall :recall?mealRecall:expeditions?frontier:idleHousing?housing:isNew?geographic:original;
   let from                 ;
   if(marked){
    const rule=input.rivalHousing;
    record(rule,['policy','from']);
    requireValid(rule.policy===RIVAL_HOUSING&&integer(rule.from,0,1_000_000),'Unknown rival workshop rule.');
    from=rule.from          ;
   }
   let weatherFrom                 , rivalWeatherRecall=false;
   if(hasWeather){
    const recordValue=input.weather;record(recordValue,['policy','from']);
    requireValid((recordValue.policy===REGIONAL_WEATHER||recordValue.policy===RIVAL_WEATHER)&&integer(recordValue.from,32,1_000_000),'Unknown regional weather policy.');
    weatherFrom=recordValue.from          ;
    rivalWeatherRecall=recordValue.policy===RIVAL_WEATHER;
   }
   let rivalClinicFrom                 ;
   if(hasClinic){const rule=input.rivalClinic;record(rule,['policy','from']);requireValid(rule.policy===RIVAL_CLINIC&&integer(rule.from,0,1_000_000),'Unknown rival clinic policy.');rivalClinicFrom=rule.from          ;}
   let headroomFrom                 ;let stockHeadroom=false;
   if(hasHeadroom){const rule=input.workshopHeadroom;record(rule,['policy','from']);requireValid((rule.policy==='ordinary-workshop-headroom-v1'||rule.policy==='ordinary-workshop-headroom-v2')&&integer(rule.from,0,1_000_000),'Unknown workshop capacity policy.');headroomFrom=rule.from          ;stockHeadroom=rule.policy==='ordinary-workshop-headroom-v2';}
   const selected=from===undefined&&weatherFrom===undefined&&rivalClinicFrom===undefined&&headroomFrom===undefined&&emergencyFarmPriorityFrom===undefined&&existingSpareShiftFrom===undefined?factory:createCivicDevelopmentNativeCampaign(industry,payment,from,weatherFrom,rivalWeatherRecall,rivalClinicFrom,headroomFrom,stockHeadroom,emergencyFarmPriorityFrom,existingSpareShiftFrom);
   array(input.frames,MAX_INFORMATION_FRAMES);
   requireValid(typeof input.end==='string'&&/^[a-f0-9]{8}$/.test(input.end),'Invalid chronicle replay identity.');
   const frames=input.frames.map(f=>wireFrame(f,diplomatic,diplomatic,relay,pairedProfile,orders&&pairedProfile)),pending=wireFrame(input.pending,false,diplomatic,relay);
   requireValid(!practice||input.workshopPractice===WORKSHOP_PRACTICE,'Unknown workshop progression policy.');
   const rules=practice?permitWorkshopPractice(progression):progression;
   const p=selected.resume(anchor,rules,price);
   const infoAt=frames.findIndex(carriesInformation);
   if(frames.length>MAX_INDUSTRIAL_FRAMES||infoAt>=0)requireValid(infoAt>=8,'Extended Information history requires eight real Industrial closes.');
   if(frames.length>MAX_FRAMES)requireValid(frames.findIndex(carriesIndustrial)===MAX_FRAMES||
      ['industrial','information'].includes(p.snapshot().world.era.progress.era),
      'Extended history requires Industrial admission proof or an Industrial anchor.');
   requireValid(practice||!p.snapshot().world.era.progress.achievements.includes('workshop-practice'),'Workshop practice requires its progression policy.');
   requireValid(p.checkpoint()===anchor,'Chronicle anchor is not canonical.');
   const rivalFrames                =[];
   const rows=[];
   for(const f of frames){
    rows.push(replay(p,f,true,rows));
    rivalFrames.push(settledRivalEvidence(p));
   }
   replay(p,pending,false,rows);
   requireValid(digest(p.checkpoint())===input.end,'Chronicle restored history disagrees with the final state.');
   requireValid(from===undefined||from<=p.snapshot().world.era.world.turn,'Invalid future rival workshop boundary.');
   requireValid(rivalClinicFrom===undefined||rivalClinicFrom<=p.snapshot().world.era.world.turn,'Invalid future rival clinic boundary.');
   requireValid(headroomFrom===undefined||headroomFrom<=p.snapshot().world.era.world.turn,'Invalid future workshop capacity boundary.');
   requireValid(emergencyFarmPriorityFrom===undefined||emergencyFarmPriorityFrom<=p.snapshot().world.era.world.turn,'Invalid future emergency farm priority boundary.');
   requireValid(existingSpareShiftFrom===undefined||existingSpareShiftFrom<=p.snapshot().world.era.world.turn,'Invalid future existing spare shift boundary.');
   return open(p,anchor,frames,rows.slice(-8),rivalFrames.slice(-MAX_FRAMES),pending,rules,price,selected,marker,idleHousing,expeditions,recall,relay,taxProfile,from,hasMandate?readMandate(input.mandate):undefined,weatherFrom,rivalWeatherRecall,rivalClinicFrom,practice,headroomFrom,stockHeadroom,emergencyFarmPriorityFrom,hasIndustrialEnding?input.industrialEnding:undefined,hasInformationEnding?input.informationEnding:undefined,existingSpareShiftFrom);
  }
 });
}

/** Standard public signature and behaviour: the relay profile is off. */
export function createChronicleCampaign(industry                    ,payment                    ,geographicNewGames=false,autonomousDiplomacy=false,reuseIdleRivalAction=false,conserveFrontier=false,recallMeals=false){
 return buildChronicle(industry,payment,geographicNewGames,autonomousDiplomacy,reuseIdleRivalAction,conserveFrontier,recallMeals,false);
}
/** Opt-in modern profile with a one-season food relay. Standard readers refuse its frames (the relay key is not a standard field). */
export function createFoodRelayChronicleCampaign(industry                    ,payment                    ){
 return buildChronicle(industry,payment,true,true,true,true,true,true);
}

/** Opt-in profile tax-recovery-v1 (isolated): the standard meal-recall configuration with the high-tax exit. Its saves carry the
 *  taxPolicy key; standard readers refuse them. It starts from an explicit copy, not from replay of ordinary history. */
export function createTaxRecoveryChronicleCampaign(industry                    ,payment                    ){
 return buildChronicle(industry,payment,true,true,true,true,true,false,true);
}

/** Opt-in modern profile with explicit construction timber orders. */
export function createConstructionOrderChronicleCampaign(industry                    ,payment                    ){
 return buildChronicle(industry,payment,true,true,true,true,true,false,false,true);
}

export function createPairedCastingChronicleCampaign(industry                    ,payment                    ){
 return buildChronicle(industry,payment,true,true,true,true,true,false,false,false,true);
}

export function createCivicDevelopmentChronicleCampaign(industry                    ,payment                    ){
 return buildChronicle(industry,payment,true,true,true,true,true,false,false,true,true,true);
}

export function createEmergencyFarmPriorityChronicleCampaign(industry,payment){
 return buildChronicle(industry,payment,true,true,true,true,true,false,false,true,true,true);
}

export const INDUSTRIAL_TRIAL_MAGIC='AEON-PRIVATE-RIVAL-INFORMATION-CAMPAIGN-2\n';
/** Explicit, isolated headless candidate. Upgrade copies validated ordinary campaign bytes; never writes the original. */
export function createPrivateIndustrialEraTrial(industry,payment,{spareShift=false}={}){
 if(spareShift!=='new-games')throw Error('Unknown seasonal workshop mode.');
 const api=spareShift?buildChronicle(industry,payment,true,true,true,true,true,false,false,true,true,true,spareShift):createCivicDevelopmentChronicleCampaign(industry,payment);
 const wrap=port=>{
  const checkpoint=()=>INDUSTRIAL_TRIAL_MAGIC+port.checkpoint();
  return Object.freeze({...port,checkpoint,forecastInput:checkpoint});
 };
 return Object.freeze({
  newGame(seed,rules,price){return wrap(api.newGame(seed,rules,price));},
  upgradeIndustrialChapter(bytes,rules,price){
   const prefix='AEON-PRIVATE-INDUSTRIAL-CHAPTER-1\n';
   if(typeof bytes!=='string'||!bytes.startsWith(prefix))throw Error('Choose an Industrial Chapter archive.');
   const copy=bytes.slice(prefix.length),restored=api.resume(copy,rules,price),s=restored.snapshot();
   if(restored.checkpoint()!==copy||s.world.era.progress.era!=='industrial'||s.chronicle.industrialEnding||s.chronicle.informationProblem!==null)throw Error('Choose an unfinished eligible Industrial archive.');
   return wrap(restored);
  },
  upgrade(bytes,rules,price){
   if(typeof bytes!=='string'||bytes.includes('ore-road-timber'))throw Error('Expected ordinary history without ore timber reservations.');
   const restored=api.resume(bytes,rules,price);
   if(restored.checkpoint()!==bytes||restored.snapshot().world.era.progress.technologies.includes('industrial-logistics'))
     throw Error('Expected exact ordinary Freight campaign bytes.');
   return wrap(restored);
  },
  resume(bytes,rules,price){
   if(typeof bytes!=='string'||!bytes.startsWith(INDUSTRIAL_TRIAL_MAGIC))throw Error('Not a private Industrial era archive.');
   const restored=api.resume(bytes.slice(INDUSTRIAL_TRIAL_MAGIC.length),rules,price);
   if(INDUSTRIAL_TRIAL_MAGIC+restored.checkpoint()!==bytes)throw Error('Noncanonical Industrial era archive.');
   return wrap(restored);
  }
 });
}
