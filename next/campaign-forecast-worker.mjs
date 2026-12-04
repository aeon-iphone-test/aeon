import {compareInformationBudget} from './gameplay/information-budget.mjs';
import {forecastFieldReserveSupply} from './engine/field-supply-forecast.mjs';
import {stageGuardedOreClose} from './gameplay/guarded-ore-circuit.mjs';
import {forecastIndustrialFreight} from './engine/campaign-forecast.mjs';
import {createPrivateIndustrialEraTrial} from './engine/campaign-chronicle.mjs';
import {compareOreRoad} from './engine/ore-road-forecast.mjs';
import {createCivicDevelopmentChronicleCampaign} from './engine/campaign-chronicle.mjs';
import {forecastFoodCorridorRefit} from './engine/food-refit-forecast.mjs';
import {createFreightClinicComparison} from './engine/freight-clinic-comparison.mjs';
import {eraRules} from './gameplay/era.mjs';
import * as industry from './gameplay/economic-demand.mjs';
import * as payment from './gameplay/market-payment.mjs';
import * as price from './gameplay/local-market.mjs';
const freightCampaign=createPrivateIndustrialEraTrial(industry,payment,{spareShift:'new-games'});
const compareClinic=createFreightClinicComparison(anchor=>freightCampaign.resume(anchor,eraRules,price));
import {forecastTradeChoices,forecastTreatyRenewal,forecastTreatyWithdrawal,forecastCivicFunding,forecastCivicTaxes,forecastTemporaryCivicTax,forecastFundingYear,forecastNewRoad} from './engine/campaign-forecast.mjs';
self.onmessage=({data})=>{
  try {
    if(data?.kind==='information-budget'&&Object.keys(data).length===3){self.postMessage(compareInformationBudget(a=>freightCampaign.resume(a,eraRules,price),data.anchor,data.turn));return;}
    if(data?.kind==='industrial-field-supply'&&Object.keys(data).length===4){self.postMessage(forecastFieldReserveSupply(bytes=>freightCampaign.resume(bytes,eraRules,price),data.anchor,data.town,data.turn));return;}
    if(data?.kind==='guarded-ore-circuit'&&typeof data.anchor==='string'){
      const staged=stageGuardedOreClose(bytes=>freightCampaign.resume(bytes,eraRules,price),data.anchor,data.command);
      self.postMessage(staged.ok?{ok:true,receipt:staged.receipt,checkpoint:staged.checkpoint}:staged);return;
    }
    if(data?.kind==='industrial-freight'){
     const {checkpoint,...view}=forecastIndustrialFreight(data.anchor,data.command);self.postMessage(view);return;
    }
    if(data&&data.kind==='ore-road-work'&&Object.keys(data).length===4){
      self.postMessage({ok:true,comparison:compareOreRoad(data.anchor,data.route,data.turn,anchor=>freightCampaign.resume(anchor,eraRules,price))});
    }else if(data&&data.kind==='food-corridor-refit'&&Object.keys(data).length===4&&typeof data.anchor==='string'){
      self.postMessage({ok:true,comparison:forecastFoodCorridorRefit(data.anchor,data.route,data.turn,anchor=>freightCampaign.resume(anchor,eraRules,price))});
    }else if(data&&data.kind==='freight-clinic'&&Object.keys(data).length===2&&typeof data.anchor==='string'){
      self.postMessage({ok:true,rows:compareClinic(data.anchor)});
    }else if(typeof data==='string'){
      self.postMessage({ok:true,rows:forecastTradeChoices(data)});
    } else if(data&&data.kind==='trade'&&Object.keys(data).length===2&&typeof data.anchor==='string'){
      self.postMessage({ok:true,rows:forecastTradeChoices(data.anchor,true)});
    } else if(data&&data.kind==='treaty'&&Object.keys(data).length===3&&typeof data.anchor==='string'&&(data.realm===2||data.realm===3)){
      self.postMessage({ok:true,rows:forecastTreatyRenewal(data.anchor,data.realm)});
    } else if(data&&data.kind==='treaty-withdrawal'&&Object.keys(data).length===3&&typeof data.anchor==='string'&&(data.realm===2||data.realm===3)){
      self.postMessage({ok:true,rows:forecastTreatyWithdrawal(data.anchor,data.realm,anchor=>freightCampaign.resume(anchor,eraRules,price))});
    } else if(data&&data.kind==='budget'&&Object.keys(data).length===2&&typeof data.anchor==='string'){
      self.postMessage({ok:true,rows:forecastCivicFunding(data.anchor)});
    } else if(data&&data.kind==='budget-year'&&Object.keys(data).length===3&&typeof data.anchor==='string'&&
      (data.pause==='granary'||data.pause==='roads'||data.pause==='clinic')){
      self.postMessage({ok:true,rows:forecastFundingYear(data.anchor,data.pause)});
    } else if(data&&data.kind==='new-road'&&Object.keys(data).length===3&&typeof data.anchor==='string'&&data.command&&
      Object.keys(data.command).every(key=>['from','to','good','funding','load'].includes(key))){
      self.postMessage({ok:true,comparison:forecastNewRoad(data.anchor,data.command)});
    } else if(data&&data.kind==='tax'&&Object.keys(data).length===2&&typeof data.anchor==='string'){
      self.postMessage({ok:true,rows:forecastCivicTaxes(data.anchor)});
    } else if(data&&data.kind==='temporary-tax'&&Object.keys(data).length===2&&typeof data.anchor==='string'){
      self.postMessage({ok:true,rows:forecastTemporaryCivicTax(data.anchor)});
    } else throw Error('Expected a supported forecast request.');
  } catch {
    self.postMessage({ok:false});
  }
};
