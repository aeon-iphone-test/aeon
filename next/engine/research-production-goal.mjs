// Local design informed by Freeciv's separation of reachable research from longer-term goals.
// Reuse the same native validators and physical forecasts; no upstream code or data is copied.
import {eraRules} from '../gameplay/era.mjs';
import {singleTickSupplyRules} from '../gameplay/depth.mjs';
import {orderWorkshopRuns} from './autonomous-tool-order.mjs';
import {fieldUseCandidate} from './rival-field-use.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
const route=['paired-casting','freight-scheduling','field-tools'];
export function fundProductionGoal(view,region,options){
 const {progress}=view,have=progress.technologies;
 if(!have.includes('paired-casting')&&(!region.civic.priorities.includes('granary')||!region.civic.report.funded.includes('granary')))return;
 if(!have.includes('commons')||!have.includes('granaries')||have.includes('field-tools'))return;
 const missing=route.filter(x=>!have.includes(x));
 const foothold=fieldUseCandidate(region.base,options);
 if(!missing.length||!foothold)return;
 if(!have.includes('paired-casting')){
  const route=region.base.routes.find(r=>r.load==='tools-order'&&r.to===foothold.town);
  const shop=region.base.towns.find(t=>t.id===route?.from);
  if(!shop||shop.stocks.timber<3||shop.stocks.ore<1)return;
 }
 // The whole reachable bill must fit the actual bank. Projections spend nothing.
 let hypothetical=view,first;
 for(const tech of missing){
  const next=eraRules.research(hypothetical,tech);
  if(!next.ok)return;
  first??={progress:next.progress,learned:tech};
  hypothetical={...hypothetical,progress:next.progress};
 }
 // Let the three ordinary research closes elapse without assuming gifts or Field Tools.
 // There must still be a physical opportunity in one normal season cycle after payment.
 if(!have.includes('paired-casting')&&hypothetical.progress.knowledge<10)return;
 const rule=singleTickSupplyRules(undefined,options.meals,true,options.geographic,options.care,undefined,options.weatherFrom,options.headroom);
 let forecast=region.base;
 for(let i=0;i<missing.length+4;i++){
  if(i>=missing.length-1){
   const plan=fieldUseCandidate(forecast,options);
   if(plan&&have.includes('paired-casting'))return first;
   if(plan){
    const used=rule.step(forecast,{type:'advance',harvestTown:plan.town},geo);
    if(used.ok){
     const b=used.state,route=b.routes.find(r=>r.load==='tools-order'&&r.to===plan.town);
     const source=b.towns.find(t=>t.id===route?.from);
     const normal=rule.step(b,{type:'advance'},geo);
     if(orderWorkshopRuns(b,source,route)===1&&normal.ok){
      const work=singleTickSupplyRules(source.id,options.meals,true,options.geographic,options.care,undefined,options.weatherFrom,options.headroom)
       .step(b,{type:'advance'},geo);
      if(work.ok&&work.state.ledger.deaths===0&&work.state.ledger.consumed.food>=normal.state.ledger.consumed.food&&
         work.state.routes.find(r=>r.id===route.id)?.lastShipped===1)return first;
     }
    }
   }
  }
  const r=rule.step(forecast,{type:'advance'},geo);
  if(!r.ok||r.state.ledger.deaths>0)return;
  forecast=r.state;
 }
}
