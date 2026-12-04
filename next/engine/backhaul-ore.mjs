import {activeCropPotential,FARM_PER_WORKER,workersOf} from '../gameplay/depth.mjs';
import {coordinatedFieldWork,earlyPhysicalDelivery} from './parallel-field-work.mjs';
import {singleTickSupplyRules} from '../gameplay/depth.mjs';
import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {readOreTrace,withOreTrace} from '../gameplay/ore-work-trace.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {orderWorkshopRuns} from './autonomous-tool-order.mjs';
import {fieldUseCandidate,fieldUseSettled} from './rival-field-use.mjs';

const get=(base,id)=>base.towns.find(t=>t.id===id);
const pop=t=>t.adults+t.youth+t.elders;
const fed=b=>readOreTrace(b.ledger).length===b.towns.length&&readOreTrace(b.ledger).every(x=>x.mealUnmet===0)&&!b.ledger.deaths;
const goods=(b,from,to,units=1,newOre=0)=>({...b,towns:b.towns.map(t=>t.id===from||t.id===to?
 {...t,stocks:{...t.stocks,ore:t.stocks.ore+(t.id===to?units:newOre-units)}}:t)});
const laneResult=(b,id)=>b.routes.find(r=>r.id===id);
function closes(base,opts,work,field){
 const r=singleTickSupplyRules(work,opts.meals,opts.shifts,opts.geographic,opts.care,undefined,opts.weatherFrom,opts.headroom)
 .step(base,field?{type:'advance',harvestTown:field}:{type:'advance'},geo);
 return r.ok?r.state:null;
}

export function backhaulQuote(base,opts){
 if(base.towns.length<3||base.towns.some(t=>t.health<75||t.warnings.includes('hunger')))return;
 const links=base.routes.filter(r=>r.load==='tools-order').flatMap(order=>{
  const workshop=get(base,order.from),farm=get(base,order.to);
  if(!workshop||!farm||workshop.focus==='food'||workshop.stocks.ore>0||farm.focus!=='food'||farm.stocks.tools!==1||
     !base.routes.some(r=>r.good==='food'&&r.from===farm.id&&r.to!==farm.id))return [];
  const supplier=base.routes.filter(r=>r.good==='food'&&r.to===workshop.id&&r.from!==farm.id&&get(base,r.from)?.stocks.ore>=2);
  return supplier.map(input=>({order,input,workshop,farm}));
 });
 if(!links.length)return;
 return withOreTrace(()=>{
  const first=closes(base,opts);
  if(!first||!fed(first))return;
  const reference=closes(first,opts);
  if(!reference||!fed(reference))return;
  for(const {order,input,workshop,farm} of links){
   const freight=laneResult(first,input.id),destination=get(first,workshop.id),source=get(first,input.from);
   if(freight.capacity-freight.lastShipped<1||source.stocks.ore<2||destination.stocks.ore!==0)continue;
   const active=activeCropPotential(base,geo,source.tile,opts.weatherFrom),prior=get(base,source.id);
   const free=prior.focus==='food'?workersOf(prior)-Math.ceil(active.food/FARM_PER_WORKER):0;
   if(free>=2&&active.ore>=2&&freight.capacity-freight.lastShipped>=2){
    const buffered=goods(first,source.id,workshop.id,2,2);
    if(orderWorkshopRuns(buffered,get(buffered,workshop.id),laneResult(buffered,order.id))===1){
     const ahead=closes(buffered,opts,workshop.id);
     if(ahead&&fed(ahead)&&laneResult(ahead,order.id)?.lastShipped===1&&
        !reference.routes.some(r=>r.good==='food'&&r.lastShipped>laneResult(ahead,r.id)?.lastShipped)){
      const combined=coordinatedFieldWork(ahead,opts,workshop.id);
      if(combined?.farmPlan.town===farm.id){
       const paired=closes(ahead,opts,workshop.id,farm.id);
       if(paired){
        const used=fieldUseCandidate(paired,opts);
        if(used?.town===farm.id){
         const outcome=closes(paired,opts,undefined,farm.id);
         if(outcome&&fed(outcome)&&fieldUseSettled(outcome,used))
          return {road:input.id,from:source.id,to:workshop.id,farm:farm.id,units:2,mine:2,season:base.turn+1,seed:base.world.seed};
        }
       }
      }
     }
    }
   }
   const buffered=goods(first,source.id,workshop.id);
   if(orderWorkshopRuns(buffered,get(buffered,workshop.id),laneResult(buffered,order.id))!==1)continue;
   let work=closes(buffered,opts,workshop.id);
   if(!work||!fed(work)||laneResult(work,order.id)?.lastShipped!==1||
      work.ledger.produced.tools!==reference.ledger.produced.tools+1||
      reference.routes.some(r=>r.good==='food'&&r.lastShipped>laneResult(work,r.id)?.lastShipped))continue;
   // One real tool can be used by the ordinary Field Tools path within the next two closes.
   for(let i=0;i<2;i++){
    const end=fieldUseCandidate(work,opts);
    if(end?.town===farm.id){
     const used=closes(work,opts,undefined,farm.id);
     if(used&&fed(used)&&fieldUseSettled(used,end))return {road:input.id,from:source.id,to:workshop.id,farm:farm.id,units:1,season:base.turn+1,seed:base.world.seed};
    }
    work=closes(work,opts);if(!work||!fed(work))break;
   }
  }
 });
}

export function backhaulFunding(world,id,q,limit,opts,keepFreight){
 const {base,civic}=world.realms[id-1].state;
 const quote=backhaulQuote(base,opts),work=quote||!keepFreight?null:coordinatedFieldWork(base,opts)??earlyPhysicalDelivery(base,opts);
 if(!quote&&!work||q.some(x=>'town' in x.command&&(quote?[quote.from,quote.to,quote.farm]:[work.shop]).includes(x.command.town)))return q;
 const planned=q.filter(x=>x.command.type==='set-programs');
 if(planned.length>1)return q;
 const prior=planned[0],p=prior?.command.priorities??civic.priorities;
 if(p.includes('roads')||p.length>=adminSlots(base.towns.reduce((n,t)=>n+pop(t),0))||
    civic.treasury<p.reduce((n,x)=>n+PROGRAM_COST[x],PROGRAM_COST.roads))return q;
 const cmd={type:'set-programs',priorities:[...p,'roads']};
 const entry={command:cmd,motive:'haul-access'};
 return prior?q.map(x=>x===prior?entry:x):q.length<limit?[...q,entry]:q;
}

