import {createSecondaryFreightLookup} from './interface/secondary-freight-map.mjs';
import {createRivalWorkSiteLookup} from './interface/rival-work-site.mjs';
import {describeWorkshopRecovery} from './interface/workshop-recovery-note.mjs';
import {createChainRoleLookup,paintChainRole,createIndustryFreightLookup,industryFreightDescription,paintSelectedIndustryFreight} from './interface/industrial-chain-map.mjs';
import {createGuardedOrePanel,reopenGuardedOrePreview} from './interface/guarded-ore-panel.mjs';
import {quoteOreProvision} from './interface/ore-provision-choice.mjs';
import {industrialFoodBuffer} from './interface/industrial-food-buffer-guidance.mjs';
import {createIndustrialEraPanel} from './interface/industrial-era-panel.mjs';
import {createPrivateIndustrialEraTrial} from './engine/campaign-chronicle.mjs';
import {industrialProblem} from './gameplay/industrial-admission.mjs';
import {activeFrontierClaims,paintFrontierClaims,claimDescription} from './frontier-claim-map.mjs';
import {suggestWinterFoodLink} from './interface/winter-road-outlook.mjs';
import {suggestMaterialsReserve} from './interface/materials-outlook.mjs';
import {suggestFirstTimberRoute} from './interface/first-timber-quote.mjs';
import {createRecentRivalConstructionLookup} from './interface/recent-construction.mjs';
import {diversifiedSupplyProgress} from './gameplay/era-year-evidence.mjs';
import {treatyClaimBlock} from './engine/polity-validation.mjs';
import {campaignFoodRoad} from './engine/campaign-road-guidance.mjs';
import {readFirstCommerceClose} from './engine/settled-commerce.mjs';
import {housingProjectSiteProblem} from './engine/tool-housing-projects.mjs';
import {TOOL_HOUSING} from './depth-contracts.mjs';
import {suggestFrontierSponsor,suggestResettlement,resettlementSpace,expeditionShortfall,describeExpeditionShortfall} from './gameplay/polity-frontier-expedition.mjs';
import {depthGeography} from './engine/depth-geography.mjs';
import {ROUTE_TIMBER_CAP,MAX_ROUTES,foodReserveTarget,quoteGuildWork,workshopProvisionTerms,settlementYieldRange} from './gameplay/depth.mjs';
import {legal} from './gameplay/polity.mjs';
import {retaskWorkshopHaul,workshopHaulTerms} from './engine/industrial-haul-retask.mjs';
import {playerTreatyOffer} from './engine/campaign-rival-treaty.mjs';
import {TRUCE_RENEWAL_TRUST} from './polity-contracts.mjs';
import {linkedRivalHousingReceipt} from './engine/rival-housing-receipt.mjs';
import {renderRivalLocalHousing, createRivalLocalBuildMarkers, renderRivalTimberCraft} from './interface/rival-local-housing-receipt.mjs';
import {createCorridorRefitPanel} from './interface/corridor-refit-panel.mjs';
import {createMandatePanel} from './interface/campaign-mandate-panel.mjs';
import {activeWeatherBand,renderRegionalWeather} from './interface/regional-weather-panel.mjs';
import {createOreRoadPanel} from './interface/ore-road-panel.mjs';
import {createChronicleCampaign,createFoodRelayChronicleCampaign,DIPLOMACY_CHRONICLE_MAGIC,MAX_CHRONICLE_BYTES} from './engine/campaign-chronicle.mjs';
import {describeClaimConsequence,nextDeliveryTreatyGuidance} from './gameplay/truce-delivery-guidance.mjs';
import {describeOpeningTradeRange} from './gameplay/interrealm-trade.mjs';
import {settlementLink} from './gameplay/settlement-link.mjs';
import {createProjectFiscalCampaign,createGranaryDispatchCampaign,createProtectedBatchCampaign,createGuildShiftsCampaign,createWorkshopStockCampaign,createRivalStockCampaign} from './engine/project-fiscal-campaign.mjs';
import {createAuditedFiscalClose,MAX_NATIVE_FISCAL_V2_BYTES,MAX_PROJECT_FISCAL_BYTES} from './engine/audited-fiscal-close.mjs';
import * as paymentRules from './gameplay/market-payment.mjs';
import {createHousingProjectMarket,MAX_HOUSING_PROJECT_MARKET_BYTES} from './engine/housing-project-market.mjs';
import {mountToolHousing} from './interface/tool-housing.mjs';
import {mountFoodRelayPanel,foodRelayModel,encodeFoodRelayBackup,decodeFoodRelayBackup} from './interface/food-relay.mjs';
import {formatRelationStatus} from './interface/polity-shell.mjs';
import {createRivalMarketCandidate,ROADS_RIVAL_MARKET_MAGIC,RIVAL_MARKET_MAGIC,MAX_RIVAL_MARKET_BYTES} from './engine/rival-market.mjs';
import {mountTradeRouteLocator} from './interface/trade-route-locator.mjs';
import {createPriorityIndustrialMarketEngine,PRIORITY_INDUSTRIAL_MARKET_MAGIC,INDUSTRIAL_MARKET_MAGIC,LOCAL_MARKET_MAGIC,MAX_LOCAL_MARKET_BYTES} from './engine/local-market.mjs';
import * as economicDemand from './gameplay/economic-demand.mjs';
import * as marketModel from './gameplay/local-market.mjs';
import {mountLocalMarketEvidence} from './interface/local-market-evidence.mjs';
import {tradePreferenceEngine,TRADE_PREFERENCE_MAGIC,MAX_TRADE_PREFERENCE_BYTES} from './engine/trade-preference-season.mjs';
import {mountTradePriority,TRADE_PRIORITY_LABELS} from './interface/trade-priority.mjs';
import {tradeChallengeEngine,MAX_TRADE_CHALLENGE_BYTES,TRADE_CHALLENGE_MAGIC} from './engine/trade-challenge.mjs';
import {projectTradeChallenge} from './gameplay/trade-challenge-model.mjs';
import {mountTradeChallenge} from './interface/trade-challenge.mjs';
import {PACKED_V11_MAGIC} from './engine/save-envelope.mjs';
import {granaryDispatchIsCommissioned,rivalEraEngine, rivalSummaries} from './engine/rival-era.mjs';
import {tradeSeasonEngine,tradeReceipts} from './engine/trade-season.mjs';
import {tradeTrustEngine,trustReceipts,MAX_TRADE_TRUST_BYTES} from './engine/trade-trust.mjs';
import {mountTradeTrustEvidence} from './interface/trade-trust-evidence.mjs';
import {mountTradeEvidence} from './interface/trade-evidence.mjs';
import {rivalRules} from './gameplay/rival-era.mjs';
import {mountRivalResearch,RIVAL_ERA_LABELS} from './interface/rival-research.mjs';
import {eraRules,quoteResearch} from './gameplay/era.mjs';
import {CAMPAIGN_PRESETS, mountCampaignGuide} from './interface/campaign-guide.mjs';
import {openWorldStore} from './world-store.mjs';
import {paintTerrainRelief} from './interface/terrain-legibility.mjs';
import {createChronicleProofs,mountProofExport} from './interface/chronicle-proof.mjs';
import {renderFreightClinicForecast} from './interface/freight-clinic-panel.mjs';
import {createFieldToolsPanel} from './interface/field-tools-panel.mjs';
import {createWorkbenchPanel,describeWorkbenchOpportunity} from './interface/workbench-panel.mjs';
import {createPlacementPanel} from './interface/placement-panel.mjs';
import {createWorkshopReservePanel} from './interface/workshop-reserve-panel.mjs';
import {createCivicDevelopmentChronicleCampaign as createConstructionOrderChronicleCampaign} from './engine/campaign-chronicle.mjs';
import {pairedBatchPlan} from './gameplay/paired-casting.mjs';
import {createCivicCastingPanel} from './interface/civic-casting-panel.mjs';
import {createToolDispatchPanel} from './interface/tool-dispatch-panel.mjs';
import {toolDispatchProblem,workersOf as workbenchWorkers,placementTerms,corridorRefitTerms,activeCropPotential,STORAGE_CAP,FARM_PER_WORKER} from './gameplay/depth.mjs';
import {openConstructionStore,encodeBackup,decodeBackup} from './interface/construction-store.mjs';
import {createConstructionGamePanel,constructionTreasury} from './interface/construction-game-panel.mjs';

const el=id=>document.getElementById(id);
const root=el('depth-app');
const say=message=>{el('save-status').textContent=message;};
const scope=new URL('./',location.href).pathname;
el('backup-file').accept='.txt,.json,text/plain,application/json';
const isTradeChallenge=new URL(location.href).searchParams.get('mode')==='trade-2026';
const mode='chronicle';
const isRoadsMarket=mode==='roads-market';
const isFoodRelay=mode==='food-relay';
const isChronicle=mode==='chronicle'||isFoodRelay;
const isRivalStock=mode==='rival-stock';
const isWorkshopStock=mode==='workshop-stock';
const usesWorkshopStock=isRivalStock||isWorkshopStock||isChronicle;
const isGuildShifts=mode==='guild-shifts';
const isProtectedMarket=mode==='protected-market';
const usesProtectedBatches=isProtectedMarket||isGuildShifts||usesWorkshopStock;
const isGranaryLogistics=mode==='granary-logistics';
const isPaidHousing=usesProtectedBatches||isGranaryLogistics||mode==='paid-housing-market';
const isWorkshopMarket=mode==='workshop-project-market';
const isHousingMarket=isPaidHousing||isWorkshopMarket||mode==='housing-project-market';
const isExecutableMarket=mode==='executable-market';
const isFiscalMarket=isPaidHousing||isExecutableMarket||mode==='fiscal-market';
const isAdaptiveRivals=isHousingMarket||isRoadsMarket||mode==='adaptive-market';
const isLocalMarket=isFiscalMarket||isAdaptiveRivals||new URL(location.href).searchParams.get('mode')==='local-market';
const localMarketEngine=createPriorityIndustrialMarketEngine(economicDemand);
const rivalMarket=createRivalMarketCandidate(economicDemand,isRoadsMarket);
const housingMarket=createHousingProjectMarket(economicDemand,isWorkshopMarket);
const __ordinaryPaidHousing=(isFoodRelay?createFoodRelayChronicleCampaign:isChronicle?createChronicleCampaign:isRivalStock?createRivalStockCampaign:isWorkshopStock?createWorkshopStockCampaign:isGuildShifts?createGuildShiftsCampaign:isProtectedMarket?createProtectedBatchCampaign:isGranaryLogistics?createGranaryDispatchCampaign:createProjectFiscalCampaign)(economicDemand,paymentRules,isChronicle,isChronicle,isChronicle,isChronicle,isChronicle);
if(location.pathname!=='/aeon/next/'&&location.pathname!=='/aeon/next/index.html')throw Error('Use the isolated Industrial trial path.');
const paidHousing=createPrivateIndustrialEraTrial(economicDemand,paymentRules,{spareShift:'new-games'});
const fiscalMarket=createAuditedFiscalClose(economicDemand,paymentRules);
const fiscalArgs=[eraRules,rivalRules,marketModel];
const MAX_BACKUP_BYTES=isChronicle?MAX_CHRONICLE_BYTES:isPaidHousing?MAX_PROJECT_FISCAL_BYTES:isFiscalMarket?MAX_NATIVE_FISCAL_V2_BYTES:isHousingMarket?MAX_HOUSING_PROJECT_MARKET_BYTES:isAdaptiveRivals?MAX_RIVAL_MARKET_BYTES:isLocalMarket?MAX_LOCAL_MARKET_BYTES:isTradeChallenge?MAX_TRADE_CHALLENGE_BYTES:MAX_TRADE_PREFERENCE_BYTES;
const marketState=state=>isHousingMarket&&!isPaidHousing?state.market:state;
const paid=a=>a?.result?.status==='audited-close'&&a.candidate;
const actual=state=>isFiscalMarket?{tradeSeason:{rivalEra:state.world,lastTrade:paid(state.audit)?state.audit.candidate:null}}:marketState(state).underlying;
const encodeSave=(state,sourcePort=port)=>(isFiscalMarket||isHousingMarket)?sourcePort.checkpoint():isAdaptiveRivals?rivalMarket.encode(state,eraRules,marketModel):isLocalMarket?localMarketEngine.encode(state,eraRules,rivalRules,marketModel):isTradeChallenge
  ? tradeChallengeEngine.encode(state,eraRules,rivalRules)
  : tradePreferenceEngine.encode(state,eraRules,rivalRules);
function renderChronicle(root){
  const snapshot=port.snapshot();
  const journal=snapshot.chronicle;
  const towns=snapshot.world.era.world.realms[0].state.base.towns;
  const townName=id=>towns.find(t=>t.id===id)?.name??'Town '+id;
  const card=document.createElement('section');
  const headline=document.createElement('h3');
  headline.textContent='Campaign Chronicle';
  const rule=document.createElement('p');
  rule.dataset.testid='chronicle-migration-rule';
  rule.textContent=journal.migrationPolicy==='geographic'?
    'Domestic migration uses the lowest travel cost among eligible towns. Towns still need food, spare beds and sufficient health.':
    'This saved world keeps its original migration rule.';
  const summary=document.createElement('p');
  summary.dataset.testid='chronicle-provisioning';
  const recent=journal.rows;
  const currentRun=(passed)=>{let n=0;for(let i=recent.length-1;i>=0&&passed(recent[i]);i--)n++;return n;};
  const fullMeals=currentRun(row=>row.commonwealth&&row.granary&&row.needed>0&&row.actual===row.needed);
  const roads=currentRun(row=>row.commonwealth&&row.roads);
  const provisioning=recent.slice(recent.length-fullMeals), manufacturing=recent.slice(recent.length-roads);
  const tools=manufacturing.reduce((sum,row)=>sum+row.toolsMade,0);
  summary.textContent=journal.provisioned?'Provisioning year verified in the latest four seasons.':
    'Provisioning readiness: '+fullMeals+'/4 Commonwealth seasons in a row with full meals and Granary funded · '+
    (provisioning.some(row=>row.foodHaul>0)?'food delivered':'needs a food route delivery')+'.';
  const industry=document.createElement('p');
  industry.dataset.testid='chronicle-industry';
  industry.textContent=journal.industrial?'Industrial year verified in the latest four seasons.':
    'Industry readiness: '+roads+'/4 Commonwealth seasons in a row with Roads funded · '+
    (manufacturing.some(row=>row.oreHaul>0)?'ore hauled':'needs an ore haul')+' · '+Math.min(TOOL_HOUSING.tools,tools)+'/'+TOOL_HOUSING.tools+
    ' tools made · '+(manufacturing.some(row=>row.toolBeds>0)?'tool-built housing finished':'needs tool-built housing')+'.';
  let recencyLoss;
  const spoilage=recent.reduce((sum,row)=>sum+row.foodSpoiled,0);
  if(spoilage>0){
    const loss=document.createElement('p');loss.dataset.testid='chronicle-food-spoilage';
    loss.textContent=spoilage+' food spoiled above storage limits over the last '+recent.length+
      (recent.length===1?' completed season.':' completed seasons.')+
      ' A full town cannot keep more stock.';
    recencyLoss=loss;
  }
  const recency=document.createElement('p');
  recency.textContent='These are rolling checks, not permanent achievements. Recent industry proof is required to retask a qualifying ore route.';
  const list=document.createElement('ul');
  list.dataset.testid='chronicle-seasons';
  for(const row of journal.rows){
    const item=document.createElement('li');
    item.textContent='Season '+row.turn+': '+row.actual+' of '+row.needed+' meals · '+
      (row.granary?'Granary funded':'Granary unfunded')+(row.roads?' · Roads funded':'')+(row.foodHaul?' · '+row.foodHaul+' routed food':'')+
      (row.oreHaul?' · '+row.oreHaul+' routed ore':'')+(row.toolsMade?' · '+row.toolsMade+' made tools':'')+
      (row.toolBeds?' · '+row.toolBeds+' tool-built beds':'');
    if(row.migrationTotal>0){
      const text=document.createElement('p');
      text.dataset.testid='chronicle-migration';
      const causes={food:'food shortage',housing:'housing pressure',both:'food and housing pressure'};
      const visible=row.migrationMoves.slice(0,3).map(move=>
        townName(move.from)+' → '+townName(move.to)+' ('+causes[move.pressure]+')');
      const count=row.migrationTotal;
      const remainder=count-visible.length;
      const subject=count===1?'1 adult moved':count+' adults moved';
      text.textContent=visible.length?subject+': '+visible.join('; ')+
        (remainder>0?' · '+remainder+' more':'')+'.':subject+'. Details are unavailable.';
      item.append(text);
    }
    list.append(item);
  }
  card.append(headline,rule,summary,industry,recency);
  const selectedGoal=campaignGoal();if(selectedGoal)card.append(selectedGoal);
  renderRegionalWeather(card,document,snapshot);
  if(recencyLoss)card.appendChild(recencyLoss);
  const works=journal.publicWorks;
  if(works){
    const note=document.createElement('p');note.dataset.testid='chronicle-public-works';
    note.textContent='Public works: '+townName(works.town)+' received '+works.units+
      ' timber by road before building housing in Season '+works.built+'. All meals were covered across the four-season window.';
    card.appendChild(note);
  }
  const proof=(path)=>mountProofExport({document,card,snapshot,path,isCurrent:s=>!busy&&port.snapshot()===s,exportProof:downloadChronicleProof});
  const investment=journal.domesticInvestment;
  if(investment){
    const completed=document.createElement('p');completed.dataset.testid='chronicle-domestic-investment';
    completed.textContent=townName(investment.town)+' received '+investment.units+' routed tools before building housing in Season '+
      investment.built+'. All meals were covered across these four Commonwealth seasons.';
    card.appendChild(completed);
    proof('domestic-investment');
  }
  const diversity=journal.diversifiedSupply;
  if(diversity){
    const note=document.createElement('p');note.dataset.testid='chronicle-diversified-supply';
    const partnerName=id=>snapshot.world.era.world.realms.find(r=>r.id===id)?.name??'Realm '+id;
    const goods=diversity.goods.map(good=>good==='wood'?'timber':good).join(' and ');
    note.textContent=(journal.mandate?.stage==='active'?'Recent trade history (separate from your chosen goal): ':'')+'Diversified supplies: paid for '+goods+' from '+diversity.partners.map(partnerName).join(' and ')+
      ' over Seasons '+diversity.first+'–'+diversity.last+'. All meals were covered.';
    card.appendChild(note);
    proof('diversified-supply');
  }else if(snapshot.world.era.progress.objective==='achieved'&&journal.paidV3){
    const progress=diversifiedSupplyProgress(recent,port.settledRivalFrames?.()??[]);
    if(progress){
      const note=document.createElement('p');note.dataset.testid='chronicle-diversified-progress';
      const goods=progress.goods.map(good=>good==='wood'?'timber':good);
      const partnerName=id=>snapshot.world.era.world.realms.find(r=>r.id===id)?.name??'Realm '+id;
      note.textContent=(journal.mandate?.stage==='active'?'Recent trade history (separate from your chosen goal): ':'')+'Diversified supply: '+progress.seasons+'/4 fully fed Commonwealth seasons in a row · '+
        Math.min(2,goods.length)+'/2 kinds of paid imports'+(goods.length?' ('+goods.join(', ')+')':'')+' · '+
        Math.min(2,progress.partners.length)+'/2 rival suppliers'+(progress.partners.length?' ('+progress.partners.map(partnerName).join(', ')+')':'')+
        '. Only actual paid deliveries in the recent window count.';
      card.appendChild(note);
    }
  }
  const routes=snapshot.world.era.world.realms[0].state.base.routes;
  const haul=routes.map(r=>port.haulTerms?.(r.id)).find(Boolean);
  if(haul){
    const explanation=document.createElement('p');
    explanation.textContent='Retasking keeps capacity '+haul.capacity+' but replaces ore with timber. '+haul.timberSpent+' timber is spent at '+haul.from+'.';
    const btn=document.createElement('button');btn.type='button';btn.className='aeon-d-btn';
    btn.dataset.testid='industrial-haul-retask';
    btn.textContent='Retask '+haul.from+' → '+haul.to+' to timber';
    btn.addEventListener('click',()=>{
      if(busy)return;
      const r=port.retaskHaul(haul.routeId);
      if(r.ok)say('Retasked '+haul.from+' → '+haul.to+' to timber. Save to keep this change.');
      else say(r.reason);
    });
    card.append(explanation,btn);
  }
  card.append(list);root.append(card);
  const advance=industrialEraPanel.research(snapshot);if(advance)root.append(advance);
}
// Private food relay panel: only in ?mode=food-relay. The guide re-renders its sheet on each state change, so every update
// goes through the current panel, and exactly one state subscription is kept.
let foodRelayUnsubscribe=null,foodRelayNotice='',foodRelayUpdate=null;
function renderFoodRelay(root){
  const refused=()=>busy?'Wait for the save operation.':null;
  const panel=mountFoodRelayPanel(root,{
    prioritize:route=>{
      const blocked=refused();if(blocked){foodRelayNotice=blocked;foodRelayUpdate?.();return;}
      const result=port.submit({type:'relay-food-road',route});
      foodRelayNotice=result.ok?'Priority committed for this season. Save to keep it.':result.reason;
      foodRelayUpdate?.();
    },
    cancel:()=>{
      const blocked=refused();if(blocked){foodRelayNotice=blocked;foodRelayUpdate?.();return;}
      const result=port.submit({type:'cancel-food-relay'});
      foodRelayNotice=result.ok?'Priority cancelled. Save to keep the change.':result.reason;
      foodRelayUpdate?.();
    },
  });
  foodRelayUpdate=()=>panel.render(foodRelayModel(port.snapshot()),foodRelayNotice);
  if(foodRelayUnsubscribe)foodRelayUnsubscribe();
  foodRelayUnsubscribe=port.subscribe(()=>{foodRelayNotice='';foodRelayUpdate?.();});
  foodRelayUpdate();
}
function renderTradeChallenge(root){
  if(isChronicle)renderChronicle(root);
  if(isFoodRelay)renderFoodRelay(root);
  if(isTradeChallenge){
    const model=projectTradeChallenge(port.snapshot().records);
    mountTradeChallenge(root).render({...model,status:model.status==='empty'?'ongoing':model.status,reason:model.next.action});
  }
  const link=document.createElement('a');
  link.href=isTradeChallenge||isLocalMarket?'?':'?mode=trade-2026';
  link.textContent=isTradeChallenge||isLocalMarket?'Return to standard campaign':'Play the 2026 Trade Challenge';
  link.className='aeon-d-btn';
  link.dataset.testid=isTradeChallenge?'exit-trade-challenge':'launch-trade-challenge';
  link.addEventListener('click',event=>{
    if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
  });
  root.appendChild(link);
  if(!isTradeChallenge&&!isLocalMarket){
    const market=link.cloneNode();
    market.href='?mode=local-market';
    market.textContent='Play with regional markets';
    market.dataset.testid='launch-local-market';
    market.addEventListener('click',event=>{
      if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
    });
    root.appendChild(market);
  }
  if(isHousingMarket||isFiscalMarket){
    const fiscal=link.cloneNode();
    fiscal.href=isPaidHousing?'?mode=executable-market':isExecutableMarket?'?mode=fiscal-market':isFiscalMarket?'?mode=housing-project-market':'?mode=fiscal-market';
    fiscal.textContent=isPaidHousing?'Return to reserve-aware trade':isExecutableMarket?'Return to standard paid trade':isFiscalMarket?'Return to housing-project markets':'Try paid regional trade';
    fiscal.dataset.testid=isPaidHousing?'exit-to-executable-market':isExecutableMarket?'exit-executable-market':isFiscalMarket?'exit-fiscal-market':'launch-fiscal-market';
    fiscal.addEventListener('click',event=>{
      if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
    });
    root.appendChild(fiscal);
    if(isWorkshopMarket||isExecutableMarket||isPaidHousing){
      const combined=link.cloneNode();
      combined.href=isPaidHousing?'?mode=workshop-project-market':'?mode=paid-housing-market';
      combined.textContent=isPaidHousing?'Return to workshop markets':'Play paid trade and housing';
      combined.dataset.testid=isPaidHousing?'exit-paid-housing-market':'launch-paid-housing-market';
      combined.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(combined);
    }
    if(isPaidHousing){
      const supply=link.cloneNode();
      supply.href=isGranaryLogistics?'?mode=paid-housing-market':'?mode=granary-logistics';
      supply.textContent=isGranaryLogistics?'Return to standard paid housing':'Preview granary logistics';
      supply.dataset.testid=isGranaryLogistics?'exit-granary-logistics':'launch-granary-logistics';
      supply.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(supply);
    }
    if(isGranaryLogistics||isProtectedMarket){
      const charter=link.cloneNode();
      charter.href=isProtectedMarket?'?mode=granary-logistics':'?mode=protected-market';
      charter.textContent=isProtectedMarket?'Return to granary logistics':'Preview protected food market';
      charter.dataset.testid=isProtectedMarket?'exit-protected-market':'launch-protected-market';
      charter.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(charter);
    }
    if(isProtectedMarket||isGuildShifts){
      const guild=link.cloneNode();
      guild.href=isGuildShifts?'?mode=protected-market':'?mode=guild-shifts';
      guild.textContent=isGuildShifts?'Return to protected food market':'Try Commonwealth workshops';
      guild.dataset.testid=isGuildShifts?'exit-guild-shifts':'launch-guild-shifts';
      guild.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(guild);
    }
    if(isGuildShifts||isWorkshopStock){
      const stock=link.cloneNode();
      stock.href=isWorkshopStock?'?mode=guild-shifts':'?mode=workshop-stock';
      stock.textContent=isWorkshopStock?'Return to Commonwealth workshops':'Try workshop stock orders';
      stock.dataset.testid=isWorkshopStock?'exit-workshop-stock':'launch-workshop-stock';
      stock.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(stock);
    }
    if(isRivalStock||isWorkshopStock){
      const rivals=link.cloneNode();
      rivals.href=isRivalStock?'?mode=workshop-stock':'?mode=rival-stock';
      rivals.textContent=isRivalStock?'Return to workshop stock orders':'Try rival workshop economy';
      rivals.dataset.testid=isRivalStock?'exit-rival-stock':'launch-rival-stock';
      rivals.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(rivals);
    }
    if(isRivalStock||isChronicle){
      const chronicle=link.cloneNode();
      chronicle.href=isChronicle?'?mode=rival-stock':'?mode=chronicle';
      chronicle.textContent=isChronicle?'Return to rival workshop economy':'Try Campaign Chronicle';
      chronicle.dataset.testid=isChronicle?'exit-chronicle':'launch-chronicle';
      chronicle.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      root.appendChild(chronicle);
    }
    if(isFiscalMarket){
      const note=document.createElement('p');
      note.className='aeon-d-note';
      note.textContent=isChronicle?'The Chronicle checks the last four actual seasons. This world saves separately.':isRivalStock?'Rivals can buy timber for their own workshops if they can feed their workers. Rival and player orders compete in the same paid market. This world saves separately.':isWorkshopStock?'Materials can buy up to two timber for a staffed town that holds ore, even while it grows food. A sale must still be available and affordable. This campaign saves separately.':isGuildShifts?'After you earn Guilds and Commons, workers not needed for a real tool run can farm locally. This campaign saves separately.':isProtectedMarket?'Food security can add one affordable food purchase without replacing the first trade or reusing its route. Purchases arrive after meals. This campaign saves separately.':'Trade moves goods and credits together. Your towns and the other realms need enough credits left for protected programs. This campaign saves separately.';
      root.appendChild(note);
      if(!isExecutableMarket&&!isPaidHousing){
        const executable=link.cloneNode();
        executable.href='?mode=executable-market';
        executable.textContent='Try reserve-aware trade';
        executable.dataset.testid='launch-executable-market';
        executable.addEventListener('click',event=>{
          if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
        });
        root.appendChild(executable);
      }
      return;
    }
  }
  if(isLocalMarket){
    const choice=link.cloneNode();
    choice.href=isAdaptiveRivals?'?mode=local-market':'?mode=adaptive-market';
    choice.textContent=isAdaptiveRivals?'Return to regional markets':'Try regional markets with adaptive rivals';
    choice.dataset.testid=isAdaptiveRivals?'exit-adaptive-market':'launch-adaptive-market';
    choice.addEventListener('click',event=>{
      if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
    });
    root.appendChild(choice);
    if(isAdaptiveRivals){
      const note=document.createElement('p');
      note.textContent=isWorkshopMarket?'Rivals can staff workshops for one season. Your housing request stays open between deliveries. Routes and truces still apply. Saves are separate.':isHousingMarket?'Crowded towns can request tools to add beds. Routes and truces still matter. This campaign saves separately.':'Rivals can change what they produce after protecting food for two seasons. This mode saves separately.';
      note.className='aeon-d-note';
      root.appendChild(note);
      const roads=link.cloneNode();
      roads.href=isRoadsMarket?'?mode=adaptive-market':'?mode=roads-market';
      roads.textContent=isRoadsMarket?'Return to adaptive markets':'Try funded-road markets';
      roads.dataset.testid=isRoadsMarket?'exit-roads-market':'launch-roads-market';
      roads.addEventListener('click',event=>{
        if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
      });
      if(!isHousingMarket)root.appendChild(roads);
      if(isRoadsMarket||isHousingMarket){
        const projects=link.cloneNode();
        projects.href=isHousingMarket?'?mode=roads-market':'?mode=housing-project-market';
        projects.textContent=isHousingMarket?'Return to funded-road markets':'Try housing projects and tool trade';
        projects.dataset.testid=isHousingMarket?'exit-housing-project-market':'launch-housing-project-market';
        projects.addEventListener('click',event=>{
          if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
        });
        root.appendChild(projects);
        if(isHousingMarket){
          const work=link.cloneNode();
          work.href=isWorkshopMarket?'?mode=housing-project-market':'?mode=workshop-project-market';
          work.textContent=isWorkshopMarket?'Return to housing-project markets':'Try workshops and imported tools';
          work.dataset.testid=isWorkshopMarket?'exit-workshop-project-market':'launch-workshop-project-market';
          work.addEventListener('click',event=>{
            if(!mayReplace('Leave this world and discard unsaved changes?'))event.preventDefault();
          });
          root.appendChild(work);
        }
      }
    }
  }
}
const newGame=seed=>isPaidHousing?wrapPaidHousing(paidHousing.newGame(seed,eraRules,marketModel)):isExecutableMarket?fiscalMarket.newExecutableMarketGame(seed,...fiscalArgs):isFiscalMarket?fiscalMarket.newGame(seed,...fiscalArgs):isHousingMarket?housingMarket.newGame(seed,eraRules,marketModel):isAdaptiveRivals?rivalMarket.newGame(seed,eraRules,marketModel):isLocalMarket?localMarketEngine.newGame(seed,eraRules,rivalRules,marketModel):isTradeChallenge?tradeChallengeEngine.newGame(eraRules,rivalRules):tradePreferenceEngine.newGame(seed,eraRules,rivalRules);
// The adapter notifies the map only after a successful transaction.
function wrapPaidHousing(source){
  const listeners=new Set();
  const execute=operation=>{
    const before=source.snapshot();
    const outcome=operation();
    if(outcome.ok&&outcome.state!==before)for(const listen of [...listeners]){
      try{listen(outcome.state);}catch{/* The transaction has already committed. */}
    }
    return outcome;
  };
  return Object.freeze({
    snapshot:()=>source.snapshot(),checkpoint:()=>source.checkpoint(),constructionOrder:()=>source.constructionOrder?.(),
    forecastInput:()=>source.forecastInput?.(),settledRivalFrames:()=>source.settledRivalFrames?.(),releaseRollingAnchor:()=>source.releaseRollingAnchor?.(),
    haulTerms:isChronicle?route=>workshopHaulTerms(source,route):undefined,
    retaskHaul:isChronicle?route=>execute(()=>{
      try{
        const completed=retaskWorkshopHaul(source,route,bytes=>paidHousing.resume(bytes,eraRules,marketModel));
        source=completed.port;
        return {ok:true,state:source.snapshot()};
      }catch(error){return {ok:false,reason:error instanceof Error?error.message:'The route was not changed.'};}
    }):undefined,
    submit:command=>execute(()=>source.submit(command)),
    selectTradePreference:typeof source.selectTradePreference==='function'?value=>execute(()=>source.selectTradePreference(value)):undefined,
    subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener);};},
  });
}
function restore(bytes){
  if(typeof bytes!=='string'||bytes.length>MAX_BACKUP_BYTES)throw Error('Invalid backup size.');
  if(isFoodRelay&&!bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC))throw Error('This save is not a food relay save.');
  if(isPaidHousing)return wrapPaidHousing(paidHousing.resume(bytes,eraRules,marketModel));
  if(isExecutableMarket)return fiscalMarket.resumeExecutableMarket(bytes,...fiscalArgs);
  if(isFiscalMarket)return fiscalMarket.resumeNativeV2(bytes,...fiscalArgs);
  if(isHousingMarket)return housingMarket.resume(bytes,eraRules,marketModel);
  if(isAdaptiveRivals){
    if(bytes.startsWith(isRoadsMarket?ROADS_RIVAL_MARKET_MAGIC:RIVAL_MARKET_MAGIC))return rivalMarket.resume(bytes,eraRules,marketModel);
    if(isRoadsMarket&&bytes.startsWith(RIVAL_MARKET_MAGIC))return rivalMarket.upgradeAdaptive(bytes,eraRules,marketModel);
    return rivalMarket.upgradeV3(bytes,eraRules,marketModel);
  }
  if(isLocalMarket){
    if(bytes.startsWith(PRIORITY_INDUSTRIAL_MARKET_MAGIC))return localMarketEngine.resume(bytes,eraRules,rivalRules,marketModel);
    if(bytes.startsWith(LOCAL_MARKET_MAGIC)||bytes.startsWith(INDUSTRIAL_MARKET_MAGIC))return localMarketEngine.upgradeMarket(bytes,eraRules,rivalRules,marketModel);
    if(bytes.startsWith(TRADE_PREFERENCE_MAGIC)){
      const prior=tradePreferenceEngine.resume(bytes,eraRules,rivalRules).snapshot();
      return localMarketEngine.upgrade(tradeTrustEngine.encode(prior.underlying),eraRules,rivalRules,marketModel);
    }
    return localMarketEngine.upgrade(bytes,eraRules,rivalRules,marketModel);
  }
  if(isTradeChallenge){
    if(!bytes.startsWith(TRADE_CHALLENGE_MAGIC))throw Error('This backup belongs to standard play.');
    return tradeChallengeEngine.resume(bytes,eraRules,rivalRules);
  }
  if(bytes.startsWith(TRADE_PREFERENCE_MAGIC))return tradePreferenceEngine.resume(bytes,eraRules,rivalRules);
  if(bytes.startsWith(PACKED_V11_MAGIC))return tradePreferenceEngine.upgrade(bytes,eraRules,rivalRules);
  const shape=JSON.parse(bytes);
  if(shape?.version===11)return tradePreferenceEngine.upgrade(bytes,eraRules,rivalRules);
  let v10=bytes;
  if(shape?.version===8||shape?.version===9){
    const v9=shape.version===8?rivalEraEngine.encode(rivalEraEngine.upgrade(bytes,eraRules,rivalRules).snapshot()):bytes;
    v10=tradeSeasonEngine.encode(tradeSeasonEngine.upgrade(v9,eraRules,rivalRules).snapshot());
  }
  const raw=tradeTrustEngine.encode(tradeTrustEngine.upgrade(v10,eraRules,rivalRules).snapshot());
  return tradePreferenceEngine.upgrade(raw,eraRules,rivalRules);
}
function canRenewRivalTreaty(relation,turn){
  return isChronicle&&!!relation&&relation.stance==='truce'&&relation.until===turn+1&&
    relation.trust>=TRUCE_RENEWAL_TRUST&&port.snapshot().world.era.progress.technologies.includes('civil-charter');
}
function describeRivalTreaty(relation,turn){
  const base=canRenewRivalTreaty(relation,turn)
    ? 'Truce ends before delivery in season '+(turn+1)+'. Civil Charter lets you renew it now.'
    : nextDeliveryTreatyGuidance(relation,turn);
  const offer=isChronicle&&relation?.a===1?playerTreatyOffer(port,relation.b):null;
  if(!offer)return base;
  const why=offer.reason==='essential-import'
    ? offer.town+' had a domestic food shortfall in both recent seasons and bought '+offer.quantity+' food.'
    : offer.town+' kept enough food in reserve across repeated sales.';
  return base+' This rival asks to renew. '+why;
}
const capabilityLabels={'mark-claim':'Marked a territorial claim','set-programs':'Adopted a civic program','set-tax':'Adopted the high tax band','advance-paired-casting':'Made and shipped tools with Paired Casting','advance-tool-harvest':'Spent a tool to ship more food','advance-paired-dispatch':'Made and delivered two tools to two farms'};
function renderRivalResearch(root){
  const panel=mountRivalResearch(root);
  panel.render(rivalSummaries(actual(port.snapshot()).tradeSeason.rivalEra).map(row=>({...row,lastUse:row.lastUse
    ? {...row.lastUse,label:capabilityLabels[row.lastUse.command]} : null})));
}
function renderTradeEvidence(root){mountTradeEvidence(root).render(tradeReceipts(actual(port.snapshot()).tradeSeason));}
function renderTrustEvidence(root){
  const snapshot=actual(port.snapshot());
  const names=new Map(snapshot.tradeSeason.rivalEra.era.world.realms.map(({id,name})=>[id,name]));
  const rows=trustReceipts(snapshot).map(row=>({id:row.id,
    partner:row.a===1 ? names.get(row.b) : names.get(row.a)+' / '+names.get(row.b),
    season:row.turn,delta:row.delta,reason:row.reason==='shipment'?'delivered':'at-cap'}));
  mountTradeTrustEvidence(root).render(rows);
}
let closeForecast;
function renderChoiceForecast(root,options){
  const box=document.createElement('section');
  box.setAttribute('aria-label',options.regionLabel);
  const run=document.createElement('button');
  run.type='button';run.className='aeon-d-btn';run.textContent=options.button;
  run.dataset.testid=options.id+'-btn';
  const status=document.createElement('p');
  status.setAttribute('role','status');status.dataset.testid=options.id+'-status';
  status.textContent=options.intro;
  const result=document.createElement('ul');result.dataset.testid=options.id+'-result';
  if(options.control)box.append(options.control);
  box.append(run,status,result);root.append(box);
  options.control?.querySelector('select')?.addEventListener('change',()=>{result.replaceChildren();status.textContent=options.intro;});
  const select=options.control?.querySelector('select');
  run.addEventListener('click',()=>{
    if(typeof Worker!=='function'){status.textContent='This comparison is not supported in this browser.';return;}
    closeForecast?.();
    const identity=port.snapshot();
    let worker,timer,running=true;
    const clear=()=>{running=false;worker?.terminate();clearTimeout(timer);run.disabled=false;if(select)select.disabled=false;if(closeForecast===cancel)closeForecast=undefined;};
    const cancel=()=>{
      if(!running)return;
      clear();
      if(box.isConnected)status.textContent='Comparison canceled. Run it again when ready.';
    };
    const finish=(rows,failure)=>{
      if(!running)return;
      clear();
      if(!box.isConnected)return;
      if(port.snapshot()!==identity){status.textContent='The world changed. Compare again.';return;}
      status.textContent=failure?'Could not complete the comparison. Nothing changed.':
        (options.heading?.(rows)??'Season '+rows[0].turn+' if you advance without other changes. ')+(options.done??'No trade has been made.');
      if(!failure)for(const row of rows){
        const item=document.createElement('li');
        item.textContent=options.line(row);
        options.afterRow?.(item,row,()=>port.snapshot()===identity);
        result.append(item);
      }
    };
    result.replaceChildren();run.disabled=true;if(select)select.disabled=true;status.textContent='Comparing…';
    try{
      worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
      closeForecast=cancel;
      worker.onmessage=({data})=>finish(data.rows,!data.ok);
      worker.onerror=()=>finish([],true);
      timer=setTimeout(()=>finish([],true),options.timeout??12000);
      worker.postMessage(options.request(port.forecastInput()));
    } catch {finish([],true);}
  });
}
function renderRoadForecast(root,selection){
  const compare=document.createElement('button');
  compare.type='button';compare.className='aeon-d-btn';compare.textContent='Preview next-season delivery';
  compare.dataset.testid='new-road-forecast-btn';
  const status=document.createElement('p');status.setAttribute('role','status');
  status.dataset.testid='new-road-forecast-status';status.hidden=true;
  const clear=()=>{status.hidden=true;status.textContent='';};
  let stopLocal;
  root.addEventListener('change',()=>{stopLocal?.();clear();});
  compare.addEventListener('click',()=>{
    if(typeof Worker!=='function'){status.hidden=false;status.textContent='Preview is unavailable in this browser.';return;}
    closeForecast?.();
    const identity=port.snapshot(),command=selection(),selectionKey=JSON.stringify(command);
    let worker,timer,active=true;
    const stop=()=>{active=false;clearTimeout(timer);worker?.terminate();compare.disabled=false;stopLocal=undefined;clear();if(closeForecast===stop)closeForecast=undefined;};
    const finish=(data)=>{
      if(!active)return;
      stop();
      if(!root.isConnected||port.snapshot()!==identity||JSON.stringify(selection())!==selectionKey){clear();return;}
      status.hidden=false;
      if(!data?.ok){status.textContent='Could not preview this road. No road opened.';return;}
      const r=data.comparison;
      if(!r.available){status.textContent=r.reason+' No road opened.';return;}
      const [baseline,planned]=r.rows;
      const cost=r.destinationTimber
        ?r.sourceTimber+' timber from '+r.source+' and '+r.destinationTimber+' from '+r.destination
        :r.sourceTimber+' timber from '+r.source;
      status.textContent='Season '+planned.turn+' if you advance unchanged: '+planned.shipped+' '+r.good+
        ' would arrive (capacity '+planned.capacity+'); '+r.destination+' would hold '+planned.toStorage+
        ' versus '+baseline.toStorage+' without this road. Build cost: '+cost+'. Meals: '+planned.meals+' of '+planned.needed+
        ' with the road, '+baseline.meals+' of '+baseline.needed+' without. No road opened.';
    };
    compare.disabled=true;status.hidden=false;status.textContent='Previewing…';
    try{
      worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
      closeForecast=stop;stopLocal=stop;worker.onmessage=({data})=>finish(data);worker.onerror=()=>finish(null);
      timer=setTimeout(()=>finish(null),12000);
      worker.postMessage({kind:'new-road',anchor:port.forecastInput(),command});
    }catch{finish(null);}
  });
  root.append(compare,status);
}
function forecastTerms(row){
  const terms=row.receipts.map(r=>(r.direction==='buy'?'buy ':'sell ')+r.quantity+' '+
    (r.good==='wood'?'timber':r.good)+' for '+r.cost+' credits').join('; ');
  return terms?terms+'.':'No player trade.';
}
function renderFreightPlan(root,label,render){
  const plan=document.createElement('details'),title=document.createElement('summary');
  plan.dataset.testid='freight-plan-disclosure';title.textContent=label;plan.append(title);
  render(plan);if(plan.children.length>1)root.append(plan);
}
function renderTradeForecast(root){
  renderChoiceForecast(root,{id:'trade-forecast',regionLabel:'Next season trade comparison',button:'Compare next season',
    intro:'Compare the trade policies from this world. Nothing is spent or saved.',
    request:anchor=>port.snapshot().chronicle?.paidV3?{kind:'trade',anchor}:anchor,
    line:row=>TRADE_PRIORITY_LABELS[row.preference]+': '+row.mealsMet+' of '+row.mealsNeeded+
      ' meals, '+row.toolsStock+' tools on hand ('+row.tools+' made), '+row.treasury+' closing credits. '+forecastTerms(row)});
}
function describeFoodRoadReserve(route,town,turn){
  if(route.good!=='food'||!town||!['reserve','food-buffer'].includes(route.load))return null;
  const people=town.youth+town.adults+town.elders;
  if(people===0)return null;
  const next=depthGeography.season(turn+1), following=depthGeography.season(turn+2);
  const one=foodReserveTarget(people,next);
  const two=foodReserveTarget(people,next,following);
  const [current,alternate]=route.load==='reserve'?[one,two]:[two,one];
  return `At current population, this road aims to leave ${current} food in town after delivery (${alternate} if switched). Delivery depends on spare food and road capacity.`;
}
function describeTradeBudgetReserve(civic,towns){
  if(!isFiscalMarket || !civic.priorities.length)return null;
  const people=towns.reduce((sum,town)=>sum+town.youth+town.adults+town.elders,0);
  const credits=paymentRules.reserveOf({realm:1,treasury:civic.treasury,priorities:civic.priorities,people});
  return credits ? `At this population, trade keeps ${credits} credits for listed services instead of spending them on imports.` : null;
}
function renderFundingForecast(root,priorities){
  if(!isChronicle||!priorities.some(p=>p==='roads'||p==='granary'||p==='clinic'))return;
  renderChoiceForecast(root,{id:'funding-forecast',regionLabel:'Next season public spending comparison',button:'Compare public spending',
    intro:'Preview the current plan and alternatives for next season, including moving Roads first when available. Nothing is changed or saved.',
    done:'The public spending plan has not changed.',request:anchor=>({kind:'budget',anchor}),
    line:row=>(row.roadsFirst?'Roads first':row.pause?'Pause '+row.pause:'Keep current plan')+': '+row.mealsMet+' of '+row.mealsNeeded+
      ' meals, '+row.foodStock+' food left, '+row.spent+' credits spent on services, '+row.treasury+' closing credits. Funded at close: '+(row.funded.join(', ')||'none')+'. Stability '+row.stability+'. '+forecastTerms(row)});
  renderFundingYear(root,priorities);
}
function renderFundingYear(root,priorities){
  if(!isChronicle||!port.snapshot().chronicle.paidV3||!priorities.length)return;
  const control=document.createElement('label');control.textContent='Service to pause ';
  const select=document.createElement('select');select.className='aeon-d-select';
  for(const service of priorities){const item=document.createElement('option');item.value=service;item.textContent=service;select.appendChild(item);}
  control.appendChild(select);
  renderChoiceForecast(root,{id:'funding-year',regionLabel:'Four-season public budget comparison',control,button:'Compare four seasons',
    intro:'Preview keeping the current plan or pausing one service for four seasons, with no extra orders. A clinic comparison follows up to three towns that start in poor health.',
    timeout:24000,done:'Nothing was spent or saved.',request:anchor=>({kind:'budget-year',anchor,pause:select.value}),
    heading:rows=>'Seasons '+rows[0].turn+'–'+rows[0].end+' if you advance without other player changes. ',
    line:row=>{
      const spent=row.seasons.reduce((n,s)=>n+s.spent,0),purchases=row.seasons.reduce((n,s)=>n+s.purchases,0);
      const meals=row.seasons.reduce((n,s)=>n+s.needed-s.meals,0),close=row.seasons.at(-1);
      return (row.pause?'Pause '+row.pause:'Keep current plan')+': '+spent+' credits on services, '+purchases+' on imports, '+
        meals+' missed meals, '+close.cash+' closing credits, stability '+close.stability+'.'+
        ((row.observedTowns??[]).length?' '+row.observedTowns.map(town=>{
          const result=close.towns.find(x=>x.id===town.id);
          return town.name+': '+(!result?.population?'no residents remain.':
            'health '+town.openingHealth+' to '+result.health+' across '+result.population+' residents.');
        }).join(' '):'');
    }});
}
function renderTaxForecast(root,oneSeasonOnly=false){
  if(!isChronicle||!port.snapshot().world.era.world.realms[0].state.base.towns.length)return;
  const labels={low:'Low',standard:'Standard',high:'High'};
  renderChoiceForecast(root,{id:'tax-forecast',regionLabel:'Next season tax comparison',button:'Compare tax bands',
    intro:'Compare available tax bands for one season with current programs. A band that funds services now may be worse for stability over time.',
    done:'No tax band has changed.',request:anchor=>({kind:'tax',anchor}),
    line:row=>labels[row.band]+(row.current?' (current)':'')+': '+row.taxReceipts+' credits in tax, '+row.spent+
      ' spent on services, '+row.treasury+' closing credits. Funded at close: '+(row.funded.join(', ')||'none')+
      '. Stability '+row.stability+'. '+row.mealsMet+' of '+row.mealsNeeded+' meals. '+forecastTerms(row)});
  if(oneSeasonOnly)return;
  const state=port.snapshot(),home=state.world.era.world.realms[0].state;
  if(!state.chronicle?.paidV3||state.world.era.progress.objective!=='achieved'||home.civic.tax==='high')return;
  const details=document.createElement('details'),label=document.createElement('summary');
  label.textContent='Plan a temporary tax increase';details.append(label);root.append(details);
  renderChoiceForecast(details,{id:'temporary-tax-forecast',regionLabel:'Four-season temporary tax comparison',
    button:'Compare four seasons',timeout:24000,
    intro:'Compare the current rate with High for two seasons, then a return to the current rate. Both previews assume no other player action. This does not schedule or change taxes.',
    done:'Nothing was changed or saved.',request:anchor=>({kind:'temporary-tax',anchor}),
    heading:rows=>'Preview for Seasons '+rows[0].seasons[0].turn+'–'+rows[0].seasons.at(-1).turn+'. ',
    line:row=>{
      const last=row.seasons.at(-1),total=field=>row.seasons.reduce((n,s)=>n+s[field],0);
      return (row.policy==='unchanged'?'Keep current rate':'High for two closes, then '+labels[last.band])+': '+
        last.treasury+' closing credits, stability '+last.stability+', '+(total('needed')-total('meals'))+
        ' missed meals, '+total('tools')+' tools made and '+total('spentOnImports')+' credits on imports. '+
        'Services funded at the final close: '+(last.funded.join(', ')||'none')+'.';
    }});
}
function renderRivalWithdrawalForecast(root,realm){
  renderChoiceForecast(root,{id:'withdrawal-forecast',regionLabel:'Current truce comparison',button:'Preview keeping or leaving',
    intro:'Compare trade with this realm next season. Preview only; nothing is withdrawn or saved.',
    done:'No change made.',request:anchor=>({kind:'treaty-withdrawal',anchor,realm}),
    line:row=>(row.withdrawn?'Leave':'Keep')+': trust '+row.trustAfterOrder+' now, '+row.trustAfterClose+
      ' after the close. '+(row.receipts.length?forecastTerms(row):'No trade with this realm.')});
}
function renderRivalTreatyForecast(root,realm,onLocate){
  renderChoiceForecast(root,{id:'treaty-forecast',regionLabel:'Renewal comparison',button:'Compare renewal and lapse',
    intro:'Compare next season’s trade and border claims. A funded example tests one actual expedition. Nothing is spent or claimed.',
    request:anchor=>({kind:'treaty',anchor,realm}),
    line:row=>(row.renewed?'Renew':'Let lapse')+': '+row.treasury+' closing credits, '+row.claims+
      ' eligible border sites. '+forecastTerms(row),
    afterRow(item,row,stillCurrent){
      if(!Object.hasOwn(row,'expedition'))return;
      const info=document.createElement('p'),ex=row.expedition;
      info.dataset.testid='treaty-funded-example';
      info.textContent=ex?'Funded example: '+ex.sponsor+' can send '+ex.people+' people, '+ex.food+
        ' food and '+ex.timber+' timber; travel uses '+ex.travelFood+' food.':'No funded expedition verified in this preview.';
      item.append(info);
      if(ex?.supplyRoad){
        const road=document.createElement('p'),r=ex.supplyRoad;
        road.dataset.testid='treaty-supply-road';
        road.textContent='A food road to '+r.destination+' can be built for '+r.cost+' timber ('+r.originTimber+
          ' from the new town, '+r.destinationTimber+' from '+r.destination+'). Capacity '+r.capacity+'; delivery depends on surplus.';
        item.append(road);
      }
      if(ex&&onLocate){
        const inspect=document.createElement('button');inspect.type='button';inspect.className='aeon-d-btn';
        inspect.dataset.testid='treaty-inspect-site';inspect.textContent='Inspect site '+ex.tile+' on the current map';
        inspect.addEventListener('click',()=>{if(stillCurrent())onLocate(ex.tile);});
        item.append(inspect);
      }
    }});
}
function renderFiscalMarket(root){
  const s=port.snapshot(),a=s.audit;
  const me=a?.accounts.find(r=>r.realm===1);
  const section=document.createElement('section');
  section.className='aeon-d-note';
  section.setAttribute('aria-label','Paid regional trade');
  const balance=document.createElement('p');
  balance.dataset.testid='fiscal-balance';
  balance.textContent=me?'Opening treasury next season: '+(usesProtectedBatches?me.closing:me.auditedClosing)+' credits.':
    'Treasury: '+s.world.era.world.realms[0].state.civic.treasury+' credits.';
  section.appendChild(balance);
  if(isGranaryLogistics||usesProtectedBatches){
    const {world,progress}=s.world.era;
    const civic=world.realms[0].state.civic;
    const active=granaryDispatchIsCommissioned(progress.technologies,civic.priorities,civic.report.funded);
    const logistics=document.createElement('p');
    logistics.dataset.testid='granary-logistics-status';
    logistics.textContent=active
      ? 'Granary supplied last season: eligible routes can carry food before meals next season.'
      : !progress.technologies.includes('granaries')
        ? 'Research Granaries to unlock early food delivery.'
        : 'Prioritize Granary and fund it for a season to commission early food delivery.';
    section.appendChild(logistics);
  }
  if(isGuildShifts||usesWorkshopStock){
    const progress=s.world.era.progress;
    const unlocked=progress.technologies.includes('guilds')&&progress.technologies.includes('commons');
    const work=document.createElement('p');
    work.dataset.testid='guild-shifts-status';
    work.textContent=unlocked
      ? 'Workshop shifts unlocked. A Craft town that produces tools can use spare workers to farm, up to local growing capacity.'
      : 'Research Guilds and Commons to unlock workshop shifts.';
    section.appendChild(work);
  }
  if(usesWorkshopStock){
    const request=document.createElement('p');
    request.dataset.testid='workshop-stock-status';
    request.textContent=s.preference==='materials'
      ? 'Next season: Materials can request up to two timber where towns already hold ore and have workers. No purchase is guaranteed.'
      : 'Choose Materials to let staffed towns with ore request timber without switching to Craft.';
    section.appendChild(request);
  }
  if(usesProtectedBatches){
    const realms=s.world.era.world.realms;
    if(s.chronicle?.rivalRenewal){
      const rel=s.world.era.world.relations.find(r=>r.a===2&&r.b===3);
      const note=document.createElement('p');
      note.dataset.testid='rival-mutual-renewal';
      note.textContent=realms[1].name+' and '+realms[2].name+
        ' renewed their trade truce through Season '+(rel.until-1)+'. Your treaties were not renewed.';
      section.appendChild(note);
    }
    if(isChronicle){
      const frames=port.settledRivalFrames(),prior=frames.at(-2),current=frames.at(-1);
      for(const actor of current?.actors??[]){
        const past=prior?.actors.find(r=>r.id===actor.id);
        for(const town of actor.towns){
          if(current.season===s.world.era.world.turn)renderRivalTimberCraft(section,document,frames.at(-3),prior,current,actor.id,town,id=>realms.find(r=>r.id===id)?.name);
          const old=past?.towns.find(t=>t.id===town.id);
          if(!old||town.housing<=old.housing)continue;
          const r=document.createElement('p');
          r.dataset.testid='rival-housing-built';
          r.textContent=realms[actor.id-1].name+' added '+(town.housing-old.housing)+' beds in '+town.name+'.';
          section.append(r);
          const link=linkedRivalHousingReceipt(prior,current,actor.id,town.id);
          if(link){
            const paid=document.createElement('p'); paid.dataset.testid='rival-housing-purchase';
            const seller=realms[0].state.base.towns.find(t=>t.id===link.sellerTown)?.name??'Your town';
            paid.textContent=seller+' sold '+link.units+' tools for '+link.credits+' credits in Season '+link.season+
              '. '+town.name+' used two tools and two timber to add '+link.beds+' beds the next season.';
            section.appendChild(paid);
          }else{
            if(renderRivalLocalHousing(section,document,frames.at(-3),prior,current,actor.id,town))r.remove();
          }
        }
      }
    }
    const lots=a?.lots??[];
    if(isChronicle && a && lots.length){
      const close=readFirstCommerceClose(a);
      const entries=[
        ...close.purchases.map(lot=>({...lot,action:'bought'})),
        ...close.sales.map(lot=>({...lot,action:'sold'})),
      ];
      const yourTrade=document.createElement('p');
      yourTrade.dataset.testid='settled-player-commerce';
      const credits=n=>n+(n===1?' credit':' credits');
      const good=({good,units})=>good==='wood'?'timber':good==='tools'&&units===1?'tool':good;
      const trades=entries.map(lot=>lot.action+' '+lot.units+' '+good(lot)+' for '+credits(lot.credits));
      yourTrade.textContent=trades.length
        ? 'Season '+close.turn+': You '+trades.join('; ') +'.'
        : 'Season '+close.turn+': No purchases or sales for your realm.';
      section.appendChild(yourTrade);
    }
    if(lots.length===0){
      const empty=document.createElement('p');
      empty.dataset.testid='protected-market-empty';
      empty.textContent='No paid trade settled this season.';
      section.appendChild(empty);
    }
    lots.forEach(({offer,units,cost},i)=>{
      const row=document.createElement('p');
      row.dataset.testid=i?'protected-food-receipt':'protected-primary-receipt';
      const label=e=>e.realm===1
        ? (usesWorkshopStock ? realms[0].state.base.towns.find(t=>t.id===e.town)?.name : null)??'Your towns'
        : realms[e.realm-1].name+(isRivalStock?' / '+(realms[e.realm-1].state.base.towns.find(t=>t.id===e.town)?.name??'Town '+e.town):'');
      const good=offer.good==='wood'?'timber':offer.good==='tools'&&units===1?'tool':offer.good;
      row.textContent=(i?'Protected food purchase: ':isRivalStock&&offer.good==='wood'&&offer.to.realm!==1?'Rival timber purchase: ':'Primary trade: ')+units+' '+good+' for '+cost+
        (cost===1?' credit. ':' credits. ')+label(offer.from)+' → '+label(offer.to)+'.';
      if(i&&offer.good==='food'&&offer.to.realm===1){
        const after=offer.destinationBefore+units;
        const short=Math.max(0,offer.destinationTarget-after);
        row.append(' After trade: '+after+' of '+offer.destinationTarget+' food in reserve; '+
          (short?short+' still short.':'target met.'));
      }
      section.appendChild(row);
    });
    if(me?.settlements.length){
      const net=document.createElement('p');
      net.dataset.testid='protected-player-trade-net';
      const delta=me.settlements.reduce((total,x)=>total+x.delta,0);
      net.textContent='Your trade balance: '+(delta>0?'+':delta<0?'−':'')+Math.abs(delta)+' credits.';
      section.appendChild(net);
    }
    if(s.closingPreference&&s.closingPreference!==s.preference){
      const note=document.createElement('p');
      note.dataset.testid='fiscal-priority-timing';
      note.textContent='This season used '+TRADE_PRIORITY_LABELS[s.closingPreference]+'. Next season uses '+TRADE_PRIORITY_LABELS[s.preference]+'.';
      section.appendChild(note);
    }
    if(isChronicle)renderFreightPlan(section,'Compare trade policies',renderTradeForecast);
    root.appendChild(section);
    return;
  }
  const event=document.createElement('p');
  event.dataset.testid='fiscal-receipt';
  const tr=a?.candidate,r=a?.result;
  if(tr&&r){
    const item=tr.good==='wood'?'timber':tr.good;
    const names=tr.from.label+' → '+tr.to.label;
    if(paid(a)){
      const quantity=a.lot?.actual??tr.delivered;
      const smaller=a.lot?.affordabilityBinding&&quantity<a.lot.offered;
      const good=item==='tools'&&quantity===1&&!smaller?'tool':item;
      event.textContent='Delivered '+quantity+(smaller?' of '+a.lot.offered:'')+' '+good+' for '+r.cost+(r.cost===1?' credit. ':' credits. ')+names+'.'+
        (smaller?' Limited by the buyer’s budget.':'');
    }
    else{
      const why=r.status==='insufficient-treasury'?'Not enough credits.':r.status==='would-invade-reserve'?'Program funds are protected.':'The trade cannot be posted.';
      event.textContent='No trade: '+tr.delivered+' '+item+' for '+r.cost+' credits. '+why+' No goods or credits moved.';
    }
  }else event.textContent=isExecutableMarket||isPaidHousing?'No affordable eligible trade settled this season.':'No paid trade this season.';
  section.appendChild(event);
  if(isPaidHousing&&s.closingPreference&&s.closingPreference!==s.preference){
    const timing=document.createElement('p');
    timing.dataset.testid='fiscal-priority-timing';
    timing.textContent='This season used '+TRADE_PRIORITY_LABELS[s.closingPreference]+'. Next season uses '+TRADE_PRIORITY_LABELS[s.preference]+'.';
    section.appendChild(timing);
  }
  if(paid(a)&&me&&me.tradeReceiptId===tr.id&&me.tradeDelta!==0){
    const change=document.createElement('p');
    change.dataset.testid='fiscal-credit-delta';
    change.textContent='Your trade balance: '+(me.tradeDelta>0?'+':'−')+Math.abs(me.tradeDelta)+' credits.';
    section.appendChild(change);
  }
  root.appendChild(section);
}
function renderLocalMarket(root,{onLocate}){
  if(isFiscalMarket){renderFiscalMarket(root);return;}
  const {underlying,lastQuote:q}=marketState(port.snapshot());
  const t=underlying.tradeSeason.lastTrade;
  const world=underlying.tradeSeason.rivalEra.era.world;
  const names=new Map(world.realms.map(r=>[r.id,r.name]));
  const label=e=>(names.get(e.realm)??'Realm '+e.realm)+' · town '+e.town;
  const partner=t?.from.realm===1?t.to.realm:t?.to.realm===1?t.from.realm:null;
  const rel=partner===null?undefined:world.relations.find(r=>r.a===1&&r.b===partner);
  const status=rel?formatRelationStatus(rel,world.turn):null;
  const relationship=status&&names.has(partner)?{partner:names.get(partner),
    stance:status.truceActive?'active':status.truceExpired?'expired':'untruced',
    turn:status.truceActive||status.truceExpired?status.until:null}:undefined;
  mountLocalMarketEvidence(root).render(t&&q?.receiptId===t.id?[{
    id:t.id,good:t.good,from:label(t.from),to:label(t.to),turn:t.turn,
    sourceQuote:q.sourceQuote,destinationQuote:q.destinationQuote,friction:q.friction,
    net:q.net,units:t.promised,delivered:t.delivered,relationship,
  }]:[],{currentTurn:underlying.tradeSeason.rivalEra.era.world.turn});
  if((isRoadsMarket||isHousingMarket)&&t&&q?.receiptId===t.id&&q.roads){
    const {baseCost,effectiveCost,sharedFundedRoadEdges}=q.roads;
    const detail=document.createElement('p');
    detail.className='aeon-d-note';
    detail.dataset.testid='funded-road-quote';
    detail.textContent=`Route cost ${baseCost} → ${effectiveCost} · ${sharedFundedRoadEdges} shared funded road edges. Indicative estimate, not a charge.`;
    root.appendChild(detail);
  }
  // Locator reveals only the player's own indexed town tiles. Trade evidence does not reveal rival geography.
  const exposed=(edge,state)=>{
    if(edge.realm!==1)return {label:label(edge),known:false};
    const town=state.tradeSeason.rivalEra.era.world.realms[0].state.base.towns.find(item=>item.id===edge.town);
    return town?{label:town.name,known:true,tile:town.tile}:{label:label(edge),known:false};
  };
  const locator=mountTradeRouteLocator(root,{onLocate({receiptId,role,tile}){
    if(busy)return;
    const state=actual(port.snapshot()), posting=state.tradeSeason.lastTrade;
    if(!posting||posting.id!==receiptId||posting.delivered<=0)return;
    const edge=role==='origin'?posting.from:posting.to;
    const visible=exposed(edge,state);
    if(visible.known&&Number.isSafeInteger(tile)&&tile===visible.tile)onLocate(tile);
  }});
  locator.render(t&&q?.receiptId===t.id?{receiptId:t.id,posted:true,delivered:t.delivered,
    origin:exposed(t.from,underlying),destination:exposed(t.to,underlying)}:null);

}
function describeWorkshopProvision(world,route){
  const snapshot=world.snapshot(),{world:era}=snapshot;
  if(!isChronicle||!snapshot.chronicle.paidV3||!era.era.progress.technologies.includes('commons'))return null;
  const own=era.era.world.realms[0].state;
  if(!own.civic.report.deliveries.some(r=>r.route===route.id&&r.units===0&&r.signal==='destination-reserve'))return null;
  const terms=workshopProvisionTerms(own.base,depthGeography,route.id);
  return terms?terms.from.name+' spends '+terms.cost.timber+' timber and '+terms.to.name+' spends '+terms.cost.tools+
    ' tool. This keeps the existing route and capacity. Food moves only when the source has a surplus.':null;
}
function describeGuildWork(townId){
  const era=port.snapshot().world.era;
  if(!era.progress.technologies.includes('guilds')||!era.progress.technologies.includes('commons'))return null;
  return quoteGuildWork(era.world.realms[0].state.base,depthGeography,townId,port.snapshot().chronicle?.weatherFrom,port.snapshot().chronicle?.workshopHeadroom===true);
}
function renderToolHousing(root,town,onBuild){
  const room=town.housing+TOOL_HOUSING.beds<=TOOL_HOUSING.max;
  const projectReady=!isPaidHousing||port.snapshot().projects.some(p=>p.realm===1&&p.town===town.id);
  const problem=isHousingMarket?housingProjectSiteProblem(town):null;
  const cause={empty:'No residents can use this expansion.', 'bed-limit':'A four-bed expansion would exceed the 20-bed limit.',
    'spare-beds':'There are already at least two spare beds.',timber:'This town needs two local timber.'}[problem];
  mountToolHousing(root,{onBuild}).render({housing:town.housing,tools:town.stocks.tools,timber:town.stocks.timber,
    available:!busy&&projectReady&&(!isHousingMarket||room)&&(!isPaidHousing||!problem),
    reason:isHousingMarket&&!room?cause:!projectReady?'Open a tool request before building.':isPaidHousing?cause:undefined});
  if(!isHousingMarket)return;
  const active=port.snapshot().projects.find(p=>p.realm===1);
  const here=active?.town===town.id;
  const eligible=!problem;
  const row=document.createElement('div');
  const state=document.createElement('p');
  state.className='aeon-d-note';
  state.dataset.testid='housing-project-status';
  state.textContent=here?(eligible?(town.stocks.tools>=2?'Two local tools reserved. Build to complete the project.':
    (town.stocks.tools===1?'One local tool reserved. Need one more from Craft or trade.':'Need two tools from Craft or trade.')):'Request paused. '+(cause??'This town cannot use it yet.')):
    active?'Finish or cancel the request in your other town.':eligible?'Request tools for four more beds, reserving up to two local tools.':'Tool requests need a crowded town, two timber and room for four beds.';
  row.appendChild(state);
  const button=document.createElement('button');
  button.type='button';
  button.className='aeon-d-btn';
  button.dataset.testid='housing-project-toggle';
  button.textContent=here?'Cancel tool request':'Request tools';
  button.disabled=busy||(!here&&(!eligible||!!active||(!isPaidHousing&&town.stocks.tools>=2)));
  button.addEventListener('click',()=>{
    if(busy||button.disabled)return;
    const r=port.submit({type:here?'cancel-housing-project':'start-housing-project',town:town.id});
    say(r.ok?(here?'Tool request canceled. Save to keep this change.':'Tool request opened. Save to keep this change.'):r.reason);
    document.querySelector('[data-testid="housing-project-toggle"]')?.focus();
  });
  row.appendChild(button);
  root.appendChild(row);
}
function renderTradePriority(root){
  if(isTradeChallenge||typeof port.selectTradePreference!=='function')return;
  let note='';
  const panel=mountTradePriority(root,{allowExports:isChronicle,allowHold:isChronicle&&port.snapshot().chronicle.paidV3,scope:isLocalMarket?'regional-market':'standard',onChange(value){
    if(!busy){
      const result=port.selectTradePreference(value);
      if(!result.ok)note=result.reason;
    }
    panel.render({priority:marketState(port.snapshot()).preference,disabled:busy,reason:note});
  }});
  panel.render({priority:marketState(port.snapshot()).preference,disabled:busy,reason:note});
}
let busy=false,store,expected=null,corrupt=false,unmount,port,savedSnapshot;
function syncUnsavedIndicator(){
  const notice=el('freight-unsaved');
  notice.hidden=!port||port.snapshot()===savedSnapshot;
}
function updateControls(){
  syncUnsavedIndicator();
  el('save').disabled=busy||!store||corrupt;
  el('resume').disabled=busy||!store;
  el('restart').disabled=busy;
  el('export-backup').disabled=busy||!port;
  el('import-backup').disabled=busy||!store;
  el('world-seed').disabled=busy||isTradeChallenge;
  root.inert=busy;
}
function describeResettlement(town){
  const s=port.snapshot();
  if(!s.chronicle?.expeditions)return null;
  const tech=s.world.era.progress.technologies;
  if(!tech.includes('commons')||!tech.includes('surveying'))return {detail:'Resettlement requires Commons and Surveying.'};
  const base=s.world.era.world.realms[0].state.base,plan=suggestResettlement(base,depthGeography,town);
  if(!plan){
    const space=resettlementSpace(base,town),site=base.towns.find(t=>t.id===town);
    if(space&&(space.food||space.timber)){
      const move=[space.food&&space.food+' food',space.timber&&space.timber+' timber'].filter(Boolean).join(' and ');
      const sponsor=suggestFrontierSponsor(base,depthGeography,site.tile);
      return {detail:'This town needs room for incoming supplies. Move out at least '+move+'.'+
        (sponsor?'':' You also need a nearby town that can spare a crew and supplies.')};
    }
    return {detail:'No nearby town can spare a crew and supplies, or this site lacks usable housing.'};
  }
  const home=base.towns.find(t=>t.id===plan.sponsorId);
  return {sponsor:plan.sponsorId,detail:home.name+' sends four residents, '+plan.cargo.food+' food and '+plan.cargo.timber+
    ' timber. Travel uses '+plan.travelFood+' food. Existing buildings and stores remain; arrivals start farming.'};
}
function frontierPlan(next,tile){
  const s=next.snapshot();
  if(!s.chronicle?.expeditions)return null;
  const w=s.world.era.world,base=w.realms[0].state.base;
  if(!base.towns.length)return null;
  if(!s.world.era.progress.technologies.includes('surveying'))
    return {reason:'Research Surveying to prepare an additional settlement.'};
  if(!w.claims.some(x=>x.tile===tile&&x.realm===1)){
    const blocked=treatyClaimBlock(w,1,tile);
    if(blocked?.length)return {reason:'Claim blocked by '+blocked.map(p=>p.name+' through Season '+(p.until-1)).join(', ')+
      '. Recheck after the treaty expires, or inspect a site farther from that realm.'};
    return {reason:'Survey and mark this site before sending a settlement expedition.'};
  }
  const reason=legal(w,1,{type:'found',tile,name:'Frontier'});
  if(reason)return {reason};
  const plan=suggestFrontierSponsor(base,depthGeography,tile);
  const workshop=suggestFrontierSponsor(base,depthGeography,tile,'workshop');
  const missing=!plan?describeExpeditionShortfall(expeditionShortfall(base,depthGeography,tile)):null;
  if(!plan&&!workshop)return {reason:missing??'No nearby town can spare the crew and supplies while keeping its own meals covered.'};
  const terms=choice=>{
    const town=base.towns.find(t=>t.id===choice.sponsorId);
    return town.name+' sends '+(choice.crew.youth+choice.crew.adults)+' people, '+choice.cargo.food+
      ' food and '+choice.cargo.timber+' timber'+(choice.cargo.ore?' plus '+choice.cargo.ore+' ore':'')+
      '. Travel uses '+choice.travelFood+(choice.travelFood===1?' ration.':' rations.');
  };
  return {plan,summary:plan?terms(plan):(missing??'No town can spare ten food for an ordinary expedition.'),
    supply:plan?describeSettlementLink(base,tile,plan):null,
    workshop:workshop?{sponsor:workshop.sponsorId,summary:terms(workshop)+
      ' Workshop cargo trades four starting food for two ore. Check the new town’s meals before keeping it on Craft.',
      supply:describeSettlementLink(base,tile,workshop)}:null,
    workshopShortfall:!workshop&&plan?describeExpeditionShortfall(expeditionShortfall(base,depthGeography,tile,'workshop')):null};
}
function guard(next){
  return Object.freeze({snapshot:()=>actual(next.snapshot()).tradeSeason.rivalEra.era,subscribe:cb=>next.subscribe(s=>cb(actual(s).tradeSeason.rivalEra.era)),
    submit(command){
      if(busy)return {ok:false,reason:'Wait for the save operation.'};
      if(command.type==='found'){
        const route=frontierPlan(next,command.tile);
        if(route?.reason)return {ok:false,reason:route.reason};
        if(route?.plan)command={...command,type:'found-expedition',sponsor:route.plan.sponsorId};
        else if(route?.workshop)return {ok:false,reason:'Choose the workshop cargo to send this expedition.'};
      }
      const result=next.submit(command);
      if(result.ok)syncUnsavedIndicator();
      return result.ok?{ok:true,state:actual(result.state).tradeSeason.rivalEra.era}:result;
    }});
}
function reuseRoadTerms(next,route){
  const snap=next.snapshot();
  if(!snap.chronicle?.expeditions||route.load!=='reserve'||route.good!=='food'||route.lastShipped!==0)return null;
  const own=snap.world.era.world.realms[0].state;
  if(!own.civic.report.deliveries.some(r=>r.route===route.id&&r.units===0&&r.signal==='destination-reserve'))return null;
  const origin=own.base.towns.find(t=>t.id===route.from);
  if(!origin||origin.stocks.timber<1)return null;
  return origin.name+' spends 1 timber to haul timber on this existing road. It will stop supplying food; its path and capacity '+route.capacity+' stay the same.';
}
function jointRouteTerms(next,fromId,toId){
  const snap=next.snapshot();
  if(!snap.chronicle?.expeditions)return null;
  const own=snap.world.era.world.realms[0].state.base;
  const from=own.towns.find(t=>t.id===fromId),to=own.towns.find(t=>t.id===toId);
  if(!from||!to||own.routes.length>=MAX_ROUTES||own.routes.some(r=>r.from===fromId&&r.to===toId))return null;
  const path=depthGeography.route(own.world,from.tile,to.tile);
  if(!path||path.capacity<1||path.cost>ROUTE_TIMBER_CAP||path.cost<=from.stocks.timber||path.cost>from.stocks.timber+to.stocks.timber)return null;
  return from.name+' contributes '+from.stocks.timber+' timber; '+to.name+' contributes '+(path.cost-from.stocks.timber)+' (total '+path.cost+'). Capacity '+path.capacity+'; actual delivery depends on surplus.';
}
function describeFoundingLand(world,tile){
  const ground=settlementYieldRange(world,depthGeography,tile);
  if(!ground)return null;
  const range=({min,max})=>min===max?String(min):min+'–'+max;
  const near=isChronicle?describeOpeningTradeRange(port.snapshot().world.era.world,tile):null;
  return 'Nearby land across seasons: food '+range(ground.food)+', timber '+range(ground.timber)+', ore '+range(ground.ore)+
    '. Potential before workers; actual output depends on focus, staffing and local supplies.'+(near?' '+near:'');
}
function describeSettlementLink(base,tile,expedition){
  const q=settlementLink(base,tile,expedition);
  if(!q)return '';
  const winter=q.winterFood===0?' Local land yields no winter food.':' Winter food potential: '+q.winterFood+' before labor.';
  if(q.kind==='no-link')return 'No walkable supply link found from your towns.'+winter;
  if(expedition){
    const funds=q.shortBy?' Still needs '+q.shortBy+' timber.':' Affordable together.';
    return 'After this expedition: '+q.origin+' can put '+q.originPayment+' timber and the outpost '+q.outpostPayment+
      ' toward the '+q.timber+'-timber road.'+funds+' Capacity '+q.capacity+'. No road is built automatically.';
  }
  const timing=q.shortBy?'; '+q.shortBy+' more needed at '+q.origin:'. Affordable today from that town';
  return 'Origin-only estimate: route from '+q.origin+' costs '+q.timber+' timber'+timing+'. Capacity '+q.capacity+' per season; actual delivery can be lower.'+winter;
}
function openConstructionBuildStore(factory,scope){return openConstructionStore(factory,scope);}
async function constructionCommand(command,guardedPreview){
  let chapterSaved=false;
  if(busy)return {ok:false,reason:'Wait for the save operation.'};
  if(corrupt){say('Local save is unreadable. Use a compatible backup to replace it. Original bytes kept.');return {ok:false,reason:'save'};}
  if(!port||port.snapshot()!==savedSnapshot){say('Save the game first, so the timber order starts from the saved state.');return {ok:false,reason:'unsaved'};}
  busy=true;updateControls();
  try{
    const reopen=bytes=>wrapPaidHousing(paidHousing.resume(bytes,eraRules,marketModel));
    const circuit=command.type==='advance-guarded-ore-circuit';
    const prepared=circuit?reopenGuardedOrePreview(port,command,guardedPreview,reopen):undefined;
    if(prepared&&!prepared.ok){say(prepared.reason);return prepared;}
    const trial=circuit?prepared.staged:reopen(port.checkpoint());
    const outcome=circuit?{ok:true}:trial.submit(command);
    if(!outcome.ok){say(outcome.reason);return outcome;}
    expected=await store.save(expected,trial.checkpoint());
    port=trial;corrupt=false;show(trial);savedSnapshot=trial.snapshot();
    chapterSaved=['finish-industrial-chapter','continue-industrial-sandbox','finish-information-campaign','continue-information-sandbox'].includes(command.type)||command.type==='research'&&command.tech==='information-networks';
    const dispatched=command.type==='advance-tool-dispatch'?trial.snapshot().world.era.world.realms[0].state.base.routes.find(r=>r.id===command.route):null;
    say(command.type==='research'&&command.tech==='information-networks'?'Information era reached and saved.':command.type==='finish-information-campaign'?'Campaign complete and saved.':command.type==='continue-information-sandbox'?'Continuing this campaign as sandbox.':command.type==='set-programs'?'Public-service budget saved.':command.type==='finish-industrial-chapter'?'Industrial chapter complete and saved.':command.type==='continue-industrial-sandbox'?'Sandbox continued and saved.':command.type==='advance-guarded-ore-circuit'?'Guarded ore circuit advanced and saved.':command.type==='research'&&command.tech==='industrial-logistics'?'Industrial era reached and saved.':command.type==='advance-industrial-freight'?'Casting and priority freight advanced one season and saved.':command.type==='choose-campaign-mandate'?'Campaign goal saved.':command.type==='recharter-campaign-mandate'?'New campaign goal saved. Earlier seasons do not count.':command.type==='finish-campaign-mandate'?'Campaign goal complete and saved.':command.type==='continue-campaign-sandbox'?'Continuing this world as a sandbox.':command.type==='refit-distribution-road'?(command.good==='timber'?'Timber corridor refitted and saved.':'Food corridor refitted and saved.'):command.type==='set-workshop-meal-reserve'?(command.enabled?'Workshop meal reserve saved.':'Ordinary Craft restored.') :command.type==='accept-work-placement'?'Work placement saved. One adult moved; no season advanced.':command.type==='build-workbench'?'Workbench built and saved. No season advanced.':command.type==='advance-tool-harvest'?'Field work completed. One tool spent; the season advanced.':command.type==='advance-tool-dispatch'?'Season advanced. This road shipped '+(dispatched?.lastShipped??0)+' tools.':command.type==='advance-paired-casting'?'Paired batch completed. The world advanced one season.':command.type==='cancel-construction-timber-order'?'Order '+command.id+' cancelled. Nothing was charged.':'Order placed: top up to '+command.amount+' timber for town '+command.town+' this season. Advance attempts the order.');
    return {ok:true};
  }catch(error){say(error instanceof Error?error.message:'The order was not saved.');return {ok:false,reason:'save'};}
  finally{
    busy=false;updateControls();
    // Remounting removes the button that had focus. Return it only after the save succeeds
    // and the new game surface is interactive; never scroll or reopen the drawer automatically.
    if(chapterSaved)root.querySelector('[data-testid="open-ledger-btn"]')?.focus({preventScroll:true});
  }
}
const industrialEraPanel=createIndustrialEraPanel({document,previewInformation(snapshot){
 if(snapshot!==port?.snapshot()||snapshot!==savedSnapshot||busy)return Promise.resolve(null);
 return new Promise(resolve=>{
  const worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
  const finish=value=>{clearTimeout(timeout);worker.terminate();resolve(value);};
  const timeout=setTimeout(()=>finish(null),25000);
  worker.onmessage=({data})=>finish(data);worker.onerror=()=>finish(null);
  worker.postMessage({kind:'information-budget',anchor:port.forecastInput(),turn:snapshot.world.era.world.turn});
 });
},snapshot:()=>port?.snapshot(),
 isSaved:s=>!busy&&!corrupt&&s===savedSnapshot,researchProblem:industrialProblem,commit:constructionCommand,preview(command,snapshot){
  if(!port||port.snapshot()!==snapshot||snapshot!==savedSnapshot)return Promise.resolve({ok:false,reason:'Save the current world before previewing.'});
  const anchor=port.forecastInput();
  return new Promise((resolve,reject)=>{
   const worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
   const finish=(fn,value)=>{clearTimeout(timer);worker.terminate();fn(value);};
   const timer=setTimeout(()=>finish(reject,Error('Preview timed out.')),12000);
   worker.onmessage=e=>finish(resolve,e.data);
   worker.onerror=()=>finish(reject,Error('Preview was unavailable.'));
   worker.postMessage({kind:'industrial-freight',anchor,command});
  });
 }});
const guardedOrePanel=createGuardedOrePanel({document,snapshot:()=>port?.snapshot(),
 isSaved:s=>!busy&&!corrupt&&s===savedSnapshot,commit:constructionCommand,preview(command,s){
  if(!port||port.snapshot()!==s||s!==savedSnapshot)return Promise.resolve({ok:false,reason:'Save before previewing.'});
  const anchor=port.checkpoint();
  return new Promise((resolve,reject)=>{
   const worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
   const finish=(fn,value)=>{clearTimeout(timer);worker.terminate();fn(value);};
   const timer=setTimeout(()=>finish(reject,Error('Preview timed out.')),12000);
   worker.onmessage=e=>finish(resolve,{...e.data,anchor,road:command.road,turn:command.turn});
   worker.onerror=()=>finish(reject,Error('Preview was unavailable.'));
   worker.postMessage({kind:'guarded-ore-circuit',anchor,command});
  });
 }});
const constructionPanel=createConstructionGamePanel({document,
  order:town=>{const turn=actual(port.snapshot()).tradeSeason.rivalEra.era.world.turn;return constructionCommand({type:'construction-timber-order',id:'ord-'+town+'-'+turn,town,amount:3,turn});},
  cancel:id=>constructionCommand({type:'cancel-construction-timber-order',id}),
  isSaved:()=>Boolean(port)&&port.snapshot()===savedSnapshot});
const civicCasting=createCivicCastingPanel({document,isSaved:()=>Boolean(port)&&port.snapshot()===savedSnapshot,
  plan:(snapshot,town)=>{const era=snapshot.world.era,t=era.world.realms[0].state.base.towns.find(x=>x.id===town);
    if(!t)return {ok:false,reason:'Choose an owned town.'};
    const base=era.world.realms[0].state.base, weather=snapshot.chronicle?.weatherFrom;
    const paired=pairedBatchPlan(t,activeCropPotential(base,depthGeography,t.tile,weather).food,era.progress.technologies.includes('paired-casting'));
    return paired.ok?{...paired,ordinary:quoteGuildWork(base,depthGeography,town,weather,snapshot.chronicle?.workshopHeadroom===true)}:paired;},
  commit:town=>constructionCommand({type:'advance-paired-casting',town})});
const toolPanel=createToolDispatchPanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>Boolean(s)&&!busy&&s===savedSnapshot,problem:toolDispatchProblem,commit:route=>constructionCommand({type:'advance-tool-dispatch',route})});
const fieldSupplyForecasts=new WeakMap();
const fieldPanel=createFieldToolsPanel({document,fieldSupplyPreview(start,town,turn){
 if(!port||busy||corrupt||port.snapshot()!==start||start!==savedSnapshot)return null;
 const base=start.world.era.world.realms[0].state.base;
 if(!base.routes.some(r=>r.from===town&&r.good==='food'&&r.load==='food-buffer'))return null;
 const memo=fieldSupplyForecasts.get(start)??new Map();fieldSupplyForecasts.set(start,memo);
 if(!memo.has(town))memo.set(town,new Promise(resolve=>{
  let worker,timer,finished=false;
  const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);worker?.terminate();resolve(value);};
  try{
   worker=new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'});
   timer=setTimeout(()=>finish(null),12000);
   worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish(null);
   worker.postMessage({kind:'industrial-field-supply',anchor:port.forecastInput(),town,turn});
  }catch{finish(null);}
 }));
 return memo.get(town);
},
snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,cropLimited:(start,town)=>{const base=start.world.era.world.realms[0].state.base,from=start.chronicle?.weatherFrom;return activeCropPotential(base,depthGeography,town.tile,from).food<=FARM_PER_WORKER*workbenchWorkers(town);},commit:constructionCommand});
const benchPanel=createWorkbenchPanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,workers:workbenchWorkers,commit:constructionCommand});
const placementPanel=createPlacementPanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,quote:(base,from,to)=>placementTerms(base,depthGeography,from,to,base.turn),commit:constructionCommand});
const workshopReserve=createWorkshopReservePanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,commit:constructionCommand,quote:(s,base,id)=>quoteGuildWork(base,depthGeography,id,s.chronicle?.weatherFrom,s.chronicle?.workshopHeadroom===true)});
function townImprovementPanel(town){const panels=[industrialEraPanel.workshop(port.snapshot(),town.id),fieldPanel(town),benchPanel(town),placementPanel(town),workshopReserve(town)].filter(Boolean);if(panels.length<2)return panels[0]??null;const wrap=document.createElement('div');wrap.append(...panels);return wrap;}
const oreRoad=createOreRoadPanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,forecastInput:()=>port.forecastInput(),makeWorker:()=>new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'})});
const corridorRefit=createCorridorRefitPanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,quote:(b,id,good)=>corridorRefitTerms(b,depthGeography,id,b.turn,good),commit:constructionCommand,forecastInput:()=>port.forecastInput(),createForecastWorker:()=>new Worker(new URL('./campaign-forecast-worker.mjs',import.meta.url),{type:'module'})});
const campaignGoal=createMandatePanel({document,snapshot:()=>port?.snapshot(),isSaved:s=>!busy&&s===savedSnapshot,commit:constructionCommand,settledFrames:s=>port?.snapshot()===s?port.settledRivalFrames?.():undefined});
function show(next){
  constructionPanel.bind(next);civicCasting.bind(next);
  if(typeof unmount==='function')unmount();
  closeForecast?.();
  if(foodRelayUnsubscribe){foodRelayUnsubscribe();foodRelayUnsubscribe=null;}
  port=next;
  const activeWorld={
    snapshot:()=>port.snapshot(),
    settledRivalFrames:()=>port.settledRivalFrames(),
  };
  const seed=actual(next.snapshot()).tradeSeason.rivalEra.era.world.seed;
  el('world-seed').value=String(seed);
  const id=CAMPAIGN_PRESETS.find(p=>p.mode==='challenge'&&p.seed===seed)?.id??'sandbox';
  unmount=mountCampaignGuide(root,guard(next),{presetId:id,seed,advise:era=>{const s=port.snapshot();return s.world.era===era?(industrialFoodBuffer(s)??suggestWinterFoodLink(s)??suggestMaterialsReserve(s)??suggestFirstTimberRoute(s)):null;},goalReady:era=>{const s=port.snapshot();return s.world.era===era&&s.chronicle?.mandateCanFinish===true;},renderFieldTools:townImprovementPanel,renderToolDispatch:(r,s)=>{const ore=oreRoad(r,s),guarded=guardedOrePanel.render(r,port.snapshot());if(ore&&guarded){const stack=document.createElement('div');stack.append(ore,guarded);return stack;}if(ore||guarded)return ore??guarded;const charter=corridorRefit(r);if(charter)return charter;if(toolDispatchProblem(s,r.id)!==null)return null;if(port.snapshot().world.era.progress.technologies.includes('freight-scheduling'))return toolPanel.render(r,s);const p=document.createElement('p');p.className='aeon-d-note';p.textContent='Research Freight Scheduling in Tech to prioritize this tools road.';return p;},renderRivalResearch,renderTradeEvidence:isProtectedMarket||isExecutableMarket||isPaidHousing?undefined:renderTradeEvidence,renderTrustEvidence:isFiscalMarket?undefined:renderTrustEvidence,renderTradeChallenge,renderTradePriority,renderLocalMarket:isLocalMarket?renderLocalMarket:undefined,renderToolHousing:isAdaptiveRivals?renderToolHousing:undefined,describeGuildWork:isChronicle?describeGuildWork:undefined,enablePublicHealth:isChronicle,quoteResearch:isChronicle?(era,tech)=>{const q=quoteResearch(era,tech);return q?{...q,workshopPractice:port.snapshot().chronicle?.workshopPractice===true}:undefined;}:undefined,isTradeChallenge,describeSettlementLink:isPaidHousing?(base,tile)=>port.snapshot().chronicle?.expeditions?null:describeSettlementLink(base,tile):undefined,describeRivalTreaty:isPaidHousing?describeRivalTreaty:undefined,canRenewRivalTreaty,renderRivalTreatyForecast:undefined,renderRivalWithdrawalForecast:renderRivalWithdrawalForecast,renderFundingForecast:sheet=>renderFreightClinicForecast(sheet,document,port.snapshot(),renderChoiceForecast),renderTaxForecast:sheet=>renderFreightPlan(sheet,'Plan next season’s taxes',root=>renderTaxForecast(root,true)),describeTradeBudgetReserve,describeFoodRoadReserve,foodReserveRoutes:isChronicle&&port.snapshot().chronicle.expeditions,toolReserveRoutes:isChronicle&&port.snapshot().chronicle.expeditions,workshopStockRoutes:isChronicle&&port.snapshot().chronicle.paidV3,quoteOreProvision:(from,to)=>quoteOreProvision(port.snapshot().world.era,from,to),describeReuseRoad:route=>reuseRoadTerms(activeWorld,route),describeWorkshopProvision:route=>describeWorkshopProvision(activeWorld,route),describeJointRoute:(from,to)=>jointRouteTerms(activeWorld,from,to),recommendFoodRoad:isChronicle&&port.snapshot().chronicle.expeditions?campaignFoodRoad:undefined,
    paidExchangeAudit:isChronicle?()=>activeWorld.snapshot().audit:undefined,
    rivalLocalBuild:isChronicle?createRivalLocalBuildMarkers(activeWorld):undefined,recentRivalConstruction:isChronicle?createRecentRivalConstructionLookup(activeWorld,s=>!busy&&s===savedSnapshot):undefined,rivalWorkSite:createRivalWorkSiteLookup(activeWorld,s=>!busy&&s===savedSnapshot),secondaryFreight:createSecondaryFreightLookup(activeWorld,s=>!busy&&s===savedSnapshot),
    rivalEraForWorld:isChronicle?(world,realm)=>{
      const current=activeWorld.snapshot().world;
      const era=current.era.world===world?current.rivals.find(r=>r.id===realm)?.progress.era:undefined;
      return Object.hasOwn(RIVAL_ERA_LABELS,era)?RIVAL_ERA_LABELS[era]:undefined;
    }:undefined,
    describeClaimConsequence:isChronicle?tile=>{
      const {era}=activeWorld.snapshot().world;
      return describeClaimConsequence(era.world,tile,era.progress.technologies.includes('surveying'));
    }:undefined,
    freightStorageCap:STORAGE_CAP,achievedInformationEra:()=>port?.snapshot().world.era.progress.era,industrialChainRole:createChainRoleLookup(()=>port.snapshot()),paintChainRole,selectedIndustryFreight:createIndustryFreightLookup(),industryFreightDescription,paintSelectedIndustryFreight,describeWorkshopRecovery:id=>describeWorkshopRecovery(port.snapshot(),id),paintTerrainRelief,frontierClaims:()=>activeFrontierClaims(port.snapshot().world.era.world),paintFrontierClaims,claimDescription,describeResearchOpportunity:(era,tech)=>tech==='workbench-plans'?describeWorkbenchOpportunity(era,workbenchWorkers):null,activeWeatherBand:(world,turn)=>activeWeatherBand(port.snapshot(),world,turn),allowFoodRoadReserve:route=>Boolean(port.snapshot().chronicle?.expeditions&&route.good==='food'&&
      (route.load==='reserve'||route.load==='food-buffer')&&actual(port.snapshot()).tradeSeason.rivalEra.era.progress.technologies.includes('commons')),renderRoadForecast:undefined,readSettledTreasury:turn=>constructionTreasury(port.snapshot(),turn),describeFoundingLand:isChronicle?describeFoundingLand:undefined,describeResettlement:isChronicle?describeResettlement:undefined,describeFrontierPlan:tile=>frontierPlan(activeWorld,tile),onSelectPreset({seed,presetId}){
    if(busy)return {ok:false,reason:'Wait for the save operation.'};
    const preset=CAMPAIGN_PRESETS.find(p=>p.id===presetId);
    if(!preset||(preset.mode==='challenge'&&preset.seed!==seed)||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
      return {ok:false,reason:'Choose a valid campaign seed.'};
    if(!mayReplace('Start a new world and discard unsaved changes?'))return {ok:false,reason:'Run change cancelled. Save unchanged.'};
    const fresh=newGame(seed);
    closeForecast?.();
    port=fresh;savedSnapshot=fresh.snapshot();constructionPanel.bind(fresh);civicCasting.bind(fresh);syncUnsavedIndicator();el('world-seed').value=String(seed);
    say('New world. Your saved game was not changed.');
    return guard(fresh);
  }});
  root.removeAttribute('aria-busy');
}
async function downloadChronicleProof(path){
  await operation(async()=>{
    const proofs=createChronicleProofs(raw=>paidHousing.resume(raw,eraRules,marketModel));
    const {packet,archive}=proofs.makeProof(port.checkpoint(),path);
    const url=URL.createObjectURL(new Blob([packet],{type:'text/plain'}));
    try{const link=document.createElement('a');link.href=url;
      link.download='aeon-chronicle-'+path+'-season-'+archive.at+'.txt';link.click();
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    say('Chronicle proof exported. Your game and backup were not changed.');
  });
}
async function operation(fn){
  if(busy)return;
  busy=true;updateControls();
  try{await fn();}
  catch(error){say(error instanceof Error?error.message:'Could not access local saves.');}
  finally{busy=false;updateControls();}
}
function mayReplace(prompt){return !port||port.snapshot()===savedSnapshot||confirm(prompt);}
function load(bytes,legacy=false){
  if(bytes===null){say('No local save.');return;}
  let decoded;
  expected=legacy?null:bytes;
  try{decoded=restore(bytes);}
  catch{corrupt=true;say('Local save could not be read. Original bytes were kept.');return;}
  expected=legacy?null:bytes;corrupt=false;show(decoded);savedSnapshot=port.snapshot();
  say((legacy?'Earlier save opened; original kept. ':'Save resumed · ')+ 'Season '+actual(savedSnapshot).tradeSeason.rivalEra.era.world.turn+'.');
}
el('save').addEventListener('click',()=>operation(async()=>{
  if(corrupt){say('Local save is unreadable. Use a compatible backup to replace it. Original bytes kept.');return;}
  const snap=port.snapshot();
  // Packing validates the authoritative save before a single CAS write.
  const bytes=encodeSave(snap);
  expected=await store.save(expected,bytes);
  savedSnapshot=snap;
  say('Saved on this device · Season '+actual(snap).tradeSeason.rivalEra.era.world.turn+'.');
}));
async function resumeLocal(){
  const current=await store.read();
  if(current!==null){load(current);return;}
  if(isTradeChallenge||isLocalMarket||isFoodRelay){load(null);return;}
  for(const version of []){
    const prior=await openConstructionBuildStore(indexedDB,scope,version);
    let bytes;try{bytes=await prior.read();}finally{prior.close();}
    if(bytes!==null){load(bytes,true);return;}
  }
  load(null);
}
el('resume').addEventListener('click',()=>{
  if(mayReplace('Resume the local save and discard unsaved changes?'))
    void operation(resumeLocal);
});
el('export-backup').addEventListener('click',()=>operation(async()=>{
  const bytes=encodeBackup(encodeSave(port.snapshot()));
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/plain'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='aeon-rival-information-campaign-v2.txt';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  say(port.snapshot()===savedSnapshot?'Current world exported. Local save unchanged.':'Current world exported, including unsaved changes. Local save unchanged.');
}));
const backup=el('backup-file');
el('import-backup').addEventListener('click',()=>backup.click());
backup.addEventListener('change',()=>{
  const file=backup.files?.[0];backup.value='';
  if(!file)return;
  void operation(async()=>{
    if(file.size<1||file.size>MAX_BACKUP_BYTES)throw Error('Backup is empty or exceeds the size limit.');
    const bytes=decodeBackup(await file.text());
    let restored;
    try{restored=restore(bytes);}
    catch{throw Error('This backup is incompatible with the current mode. No save was changed.');}
    const snapshot=restored.snapshot();
    const canonical=encodeSave(snapshot,restored);
    if(!confirm('Replace the local save with the backup at Season '+actual(snapshot).tradeSeason.rivalEra.era.world.turn+'?')){
      say('Restore cancelled. No save was changed.');return;
    }
    expected=await store.save(expected,canonical);
    corrupt=false;
    show(restored);
    savedSnapshot=snapshot;
    say('Backup restored · Season '+actual(snapshot).tradeSeason.rivalEra.era.world.turn+'.');
  });
});
el('restart').addEventListener('click',()=>{
  const seed=el('world-seed').valueAsNumber;
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff){say('Enter a seed from 0 to 4294967295.');return;}
  if(!mayReplace('Start a new world and discard unsaved changes?'))return;
  show(newGame(seed));
  savedSnapshot=port.snapshot();
  el('session-menu').open=false;
  say('New world. Your saved game was not changed.');
});
show(newGame(2026));
savedSnapshot=port.snapshot();
await operation(async()=>{store=await openConstructionBuildStore(indexedDB,scope,isFoodRelay?14:12,isFoodRelay?'food-relay':isChronicle?'chronicle':isRivalStock?'rival-stock':isWorkshopStock?'workshop-stock':isGuildShifts?'guild-shifts':isProtectedMarket?'protected-market':isGranaryLogistics?'granary-logistics':isPaidHousing?'paid-housing-market':isWorkshopMarket?'workshop-project-market':isExecutableMarket?'executable-market':isFiscalMarket?'fiscal-market':isHousingMarket?'housing-project-market':isRoadsMarket?'roads-market':isAdaptiveRivals?'adaptive-market':isLocalMarket?'local-market':isTradeChallenge?'trade-challenge':'priority-world');await resumeLocal();});

document.addEventListener('visibilitychange',()=>{if(document.hidden)port?.releaseRollingAnchor?.();});
window.addEventListener('pagehide',()=>port?.releaseRollingAnchor?.());
