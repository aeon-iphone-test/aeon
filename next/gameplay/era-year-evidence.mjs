import {readOreTrace} from './ore-work-trace.mjs';
import {migrationMoves} from './depth-migration-trace.mjs';
import {TOOL_HOUSING} from '../depth-contracts.mjs';
                                                           
import {depthGeography} from '../engine/depth-geography.mjs';
import {demandOf,HOUSING_COST_TIMBER} from './depth.mjs';
const household=(t                                           )=>t.youth+t.adults+t.elders;
export function committedYearRow(before              ,after              ,toolHouses=0,toolTowns                  =Object.freeze([]),ordinaryHousing                  =Object.freeze([])){
 const pre=before.era.world.realms[0].state.base;
 const own=after.era.world.realms[0].state;
 const post=own.base;
 if(pre.world.seed!==post.world.seed||post.turn!==pre.turn+1)throw Error('Expected one completed season in the same world.');
 const needed=pre.towns.reduce((sum,t)=>sum+demandOf(household(t),depthGeography.season(pre.turn)),0);
 const actual=post.ledger.consumed.food;
 if(actual>needed)throw Error('Meal consumption exceeds committed starting demand.');
 return Object.freeze({turn:post.turn,needed,actual,foodSpoiled:post.ledger.spoiled.food,granary:own.civic.report.funded.includes('granary'),
  commonwealth:after.era.progress.objective==='achieved',
  industrialActive:before.era.progress?.era==='industrial'&&after.era.progress.era==='industrial',
  informationActive:before.era.progress?.era==='information'&&after.era.progress.era==='information',
  foodHaul:post.routes.filter(x=>x.good==='food').reduce((sum,x)=>sum+x.lastShipped,0),
  migrationTotal:post.ledger.migrated,migrationMoves:migrationMoves(post.ledger),
  roads:own.civic.report.funded.includes('roads'),
  oreHaul:post.routes.filter(x=>x.good==='ore').reduce((sum,x)=>sum+x.lastShipped,0),
  oreFreight:Object.freeze(post.routes.filter(r=>r.good==='ore'&&r.lastShipped>0).map(r=>Object.freeze({from:r.from,to:r.to,units:r.lastShipped}))),
  liveExtraction:Object.freeze(readOreTrace(post.ledger).filter(x=>x.oreAfterWork>x.oreBefore).map(x=>Object.freeze({town:x.town,units:x.oreAfterWork-x.oreBefore}))),
  liveCraft:Object.freeze(readOreTrace(post.ledger).filter(x=>x.toolsAfterWork>x.toolsBefore&&x.oreAfterWork<x.oreBefore).
   map(x=>Object.freeze({town:x.town,tools:x.toolsAfterWork-x.toolsBefore,ore:x.oreBefore-x.oreAfterWork}))),
  toolsMade:post.ledger.produced.tools,toolBeds:toolHouses*TOOL_HOUSING.beds,
  toolTowns:Object.freeze([...toolTowns]),toolFreight:Object.freeze(post.routes.filter(r=>r.good==='tools'&&r.lastShipped>0)
   .map(r=>Object.freeze({from:r.from,to:r.to,units:r.lastShipped}))),
  ordinaryHousing:Object.freeze([...ordinaryHousing]),
  timberFreight:Object.freeze(post.routes.filter(r=>r.good==='timber'&&r.lastShipped>0)
   .map(r=>Object.freeze({from:r.from,to:r.to,units:r.lastShipped}))),
  healthyTowns:Object.freeze(post.towns.filter(t=>household(t)>0&&t.health>=60&&household(t)<=t.housing).map(t=>t.id))});
}
                                                        
const commonwealthWindow=(rows                   )=>rows.length===4&&rows.every((x,i)=>x.turn===rows[0] .turn+i&&x.commonwealth);
export function provisioningYear(rows                   ){
 return commonwealthWindow(rows)&&rows.every(x=>x.needed>0&&x.actual===x.needed&&x.granary)
  &&rows.some(x=>x.foodHaul>0);
}

export function industryYear(rows                   ){
 return commonwealthWindow(rows)&&rows.every(x=>x.roads)&&rows.some(x=>x.oreHaul>0)
  &&rows.reduce((n,x)=>n+x.toolsMade,0)>=TOOL_HOUSING.tools
  &&rows.some(x=>x.toolBeds>0);
}

// Optional mature milestone: real freight before recipient housing, with every meal covered.
// This is bounded recent evidence, neither a perpetual unlock nor proof of individually tracked tool units.
export function domesticInvestmentYear(rows                   ){
 if(!commonwealthWindow(rows)||rows.some(x=>x.needed<=0||x.actual!==x.needed))return null;
 for(let i=1;i<rows.length;i++){
  const built=rows[i] ;
  for(const town of built.toolTowns){
   if(!rows.slice(i).every(row=>row.healthyTowns.includes(town)))continue;
   const shipped=rows.slice(0,i).flatMap(row=>row.toolFreight.filter(r=>r.to===town).map(r=>({...r,season:row.turn})));
   const units=shipped.reduce((n,r)=>n+r.units,0);
   if(units>=TOOL_HOUSING.tools)return Object.freeze({town,units,built:built.turn,firstShipment:shipped[0] .season});
  }
 }
 return null;
}

/** A distinct ordinary-housing path: recent real timber haul to an inhabited town followed by a paid build.
 * A delivery is not claimed as the identity of the individual timber units used.
 */
export function publicWorksYear(rows                   ){
 if(!commonwealthWindow(rows)||rows.some(x=>x.needed<=0||x.actual!==x.needed))return null;
 for(let i=1;i<rows.length;i++){
  const row=rows[i] ;
  for(const town of row.ordinaryHousing){
   if(!rows.slice(i).every(r=>r.healthyTowns.includes(town)))continue;
   const prior=rows.slice(0,i).flatMap(r=>r.timberFreight.filter(f=>f.to===town).map(f=>({units:f.units,season:r.turn})));
   const units=prior.reduce((n,x)=>n+x.units,0);
   if(units>=HOUSING_COST_TIMBER)return Object.freeze({town,units,built:row.turn,firstShipment:prior[0] .season});
  }
 }
 return null;
}

                                                                           
                                                                                                                
                                                                                         
                                                                    
     
/** Account for paid imports in the current contiguous, fully fed Commonwealth tail. */
export function diversifiedSupplyProgress(rows                   ,frames                       ){
 if(!rows.length||rows.length>4||frames.length!==rows.length)return null;
 let first=rows.length;
 for(let i=rows.length-1;i>=0;i--){
  const row=rows[i] , frame=frames[i] ;
  if(!row.commonwealth||row.needed<=0||row.actual!==row.needed||
     !frame.market||frame.season!==row.turn||frame.market.turn!==row.turn||
     (i<rows.length-1&&rows[i+1] .turn!==row.turn+1))break;
  first=i;
 }
 const goods=new Set        (),rivals=new Set        ();
 const supplies=[];
 for(let i=first;i<rows.length;i++){
  const frame=frames[i] ,market=frame.market ;
  const paid=(realm       ,id       ,amount       )=>{
   const receipts=market.accounts.find(a=>a.realm===realm)?.settlements.filter(r=>r.receiptId===id);
   return receipts?.length===1&&receipts[0] .delta===amount;
  };
  for(const {offer,cost,units} of market.lots){
   if(offer.to.realm!==1||(offer.from.realm!==2&&offer.from.realm!==3)||units<1||cost<1)continue;
   const receipt=frame.season+':'+offer.id;
   if(!paid(1,receipt,-cost)||!paid(offer.from.realm,receipt,cost))continue;
   rivals.add(offer.from.realm);goods.add(offer.good);
   supplies.push(Object.freeze({turn:frame.season,partner:offer.from.realm,good:offer.good,units,cost}));
  }
 }
 return Object.freeze({seasons:rows.length-first,first:rows[first]?.turn??null,last:rows.at(-1) .turn,
   partners:Object.freeze([...rivals].sort()),goods:Object.freeze([...goods].sort()),supplies:Object.freeze(supplies)});
}

/** Two real paying suppliers of distinct actual goods in a healthy recent Commonwealth year. */
export function diversifiedSupplyYear(rows                   ,frames                       ){
 if(!commonwealthWindow(rows))return null;
 const progress=diversifiedSupplyProgress(rows,frames);
 if(!progress||progress.seasons!==4||progress.first===null||progress.partners.length<2||progress.goods.length<2)return null;
 const {first,last,partners,goods,supplies}=progress;
 return Object.freeze({first,last,partners,goods,supplies});
}
