// Production binding for the paid project market. Existing modes retain their exact readers.
                                                     
import {createAuditedFiscalClose} from './audited-fiscal-close.mjs';
                                                                           
import {fundedRoadFriction} from './funded-road-friction.mjs';
import {rivalEraEngine,forkRivalEraPort} from './rival-era.mjs';
import {planInterrealmDelivery} from './trade-season.mjs';
import {withTaxRecovery} from '../gameplay/rival-economy-tax-recovery.mjs';
import {createHousingProjectLifecycle,frozenHousingToolDemand} from './housing-project-lifecycle.mjs';
import {cancelHousingProject,readHousingProjects,startHousingProject} from './tool-housing-projects.mjs';
                                                                 
                                                            
                                                                     

function projectAdapter(protectedMeals                                                                                                                                                        ,reuseIdleRivalAction=false,conserveFrontier=false,recallMeals=false,taxRecovery=false,orders=false,rivalHousingFrom        ,weatherFrom        ,rivalWeatherRecall=false,rivalClinicFrom        ,workshopHeadroomFrom        ,workshopStockHeadroom=false,emergencyFarmPriorityFrom,existingSpareShiftFrom)                                            {
 const geographic=protectedMeals==='geographic-rival-stock'||protectedMeals==='geographic-paired-casting';
 const rivals=geographic||protectedMeals==='rival-stock';
 return Object.freeze({
  ...(protectedMeals?{profile:protectedMeals===true?'protected-meals'         :protectedMeals}:{}),
  runtime:Object.freeze({engine:rivalEraEngine,fork:forkRivalEraPort}),
  ...(orders?{constructionOrders:true         }:{}),
  read:readHousingProjects,
  start:startHousingProject,
  cancel:cancelHousingProject,
  rules(projects                ){
    return {plan:(world,trade,selection)=>planInterrealmDelivery(world,trade,{...selection,effectivePathCost:fundedRoadFriction,reserveWorkshopWood:protectedMeals==='workshop-stock'||rivals,autonomousWorkshopRestock:rivals}),
      projectToolDemand:world=>frozenHousingToolDemand(world,projects)};
  },
  create(progression){
    const lifecycle=createHousingProjectLifecycle(progression,true,reuseIdleRivalAction,conserveFrontier,recallMeals,rivalHousingFrom,emergencyFarmPriorityFrom);
    // The rival rules of this profile exactly as before the opt-in; only the proposal list is wrapped when taxRecovery is set.
    const rivalsOf=()=>protectedMeals?Object.freeze({...lifecycle.rivals,...(existingSpareShiftFrom===undefined?{}:{existingSpareShiftFrom}),...(workshopHeadroomFrom===undefined?{}:{workshopHeadroomFrom,workshopStockHeadroom}),...(rivalClinicFrom===undefined?{}:{rivalClinicFrom}),...(weatherFrom===undefined?{}:{weatherFrom,rivalWeatherRecall}),...(geographic?{geographicMigration:true         }:{}),protectedMeals:protectedMeals===true?true         :'commissioned-granary'         ,
        ...(protectedMeals==='guild-shifts'||protectedMeals==='workshop-stock'||rivals?{guildShifts:true         }:{})}):lifecycle.rivals;
    return {
      progression:lifecycle.playerRules,
      rivals:taxRecovery?Object.freeze({...rivalsOf(),chooseRivalProposals:withTaxRecovery(rivalsOf().chooseRivalProposals       )}):rivalsOf(),
      begin:lifecycle.begin,
      prepare(world){lifecycle.projectToolDemand(world);return lifecycle.pending();},
      finish(command,before,after){lifecycle.finishPlayer(before,after,command              );return lifecycle.pending();},
      end:lifecycle.reset,
    };
  },
 });
}

export function createProjectFiscalCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter(false));
}

/** Isolated private development mode; does not read or alter a standard campaign save. */
export function createProtectedMealsCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter(true));
}

/** Opt-in development policy: a realm needs an active granary and proven technology. */
export function createGranaryDispatchCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('commissioned-granary'));
}

/** Isolated rolling market campaign; older campaign readers do not accept its save marker. */
export function createProtectedBatchCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('protected-market'));
}

/** Candidate after-Commonwealth labor allocation, isolated from older profiles. */
export function createGuildShiftsCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('guild-shifts'));
}

 /** Opt-in Materials priority with a bounded, stock-backed timber target. */
export function createWorkshopStockCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('workshop-stock'));
}

/** Isolated test profile: rivals evaluate their own affordable stock orders. */
export function createRivalStockCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('rival-stock'));
}

/** Explicitly versioned geography; older rival saves retain founding-order migration. */
/** Opt-in profile tax-recovery-v1: the meal-recall configuration with the high-tax exit (see gameplay/rival-economy-tax-recovery.mts). */
export function createTaxRecoveryMealRecallCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('geographic-rival-stock',true,true,true,true,true));
}

export function createGeographicRivalStockCampaign(industry                    ,payment                    ,reuseIdleRivalAction=false,conserveFrontier=false,recallMeals=false){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('geographic-rival-stock',reuseIdleRivalAction,conserveFrontier,recallMeals));
}

/** Opt-in construction timber orders on the modern geographic profile. Standard campaigns never accept these commands. */
export function createOrderedGeographicRivalStockCampaign(industry                    ,payment                    ,reuseIdleRivalAction=false,conserveFrontier=false,recallMeals=false){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('geographic-rival-stock',reuseIdleRivalAction,conserveFrontier,recallMeals,false,true));
}

export function createPairedCastingNativeCampaign(industry                    ,payment                    ){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('geographic-paired-casting',true,true,true));
}

export function createCivicDevelopmentNativeCampaign(industry                    ,payment                    ,rivalHousingFrom        ,weatherFrom        ,rivalWeatherRecall=false,rivalClinicFrom        ,workshopHeadroomFrom        ,workshopStockHeadroom=false,emergencyFarmPriorityFrom,existingSpareShiftFrom){
  return createAuditedFiscalClose(industry,payment).nativeProjectCampaign(projectAdapter('geographic-paired-casting',true,true,true,false,true,rivalHousingFrom,weatherFrom,rivalWeatherRecall,rivalClinicFrom,workshopHeadroomFrom,workshopStockHeadroom,emergencyFarmPriorityFrom,existingSpareShiftFrom));
}
