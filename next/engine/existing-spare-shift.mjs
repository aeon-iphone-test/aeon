import {withSeasonalCraft} from '../gameplay/seasonal-craft.mjs';
import {activeCropPotential,FARM_PER_WORKER,singleTickSupplyRules,workersOf,demandOf} from '../gameplay/depth.mjs';
import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {withSpareFreight} from '../gameplay/spare-freight.mjs';
const pop=t=>t.adults+t.youth+t.elders, get=(b,id)=>b.towns.find(t=>t.id===id), ship=(b,id)=>b.routes.find(r=>r.id===id)?.lastShipped??0;
const byId=(a,b)=>a.id-b.id;
const fed=b=>b&&readOreTrace(b.ledger).length===b.towns.length&&!b.ledger.deaths&&readOreTrace(b.ledger).every(r=>!r.mealUnmet);
const safe=t=>pop(t)>0&&t.health>=75&&!t.warnings.includes('hunger');
export function scheduleSpareShift(world,rival,q,limit,o){
 if(!['industrial','information'].includes(rival.progress.era))return;
 const {base:b,civic}=world.realms[rival.id-1].state;
 if(q.some(x=>!['mark-claim','set-programs'].includes(x.command.type)))return;
 const program=q.filter(x=>x.command.type==='set-programs');if(program.length>1)return;
 const priorities=program[0]?.command.priorities??civic.priorities;
 const budget=[...new Set([...priorities,'roads'])];
 if(budget.length>adminSlots(b.towns.reduce((a,t)=>a+pop(t),0))||civic.treasury<budget.reduce((a,k)=>a+PROGRAM_COST[k],0))return;
 const kept=q.filter(x=>x.command.type!=='set-programs');
 const jointBudget=[...new Set([...civic.priorities,...priorities,'roads','granary'])];
 const jointOrder=jointBudget.length<=adminSlots(b.towns.reduce((a,t)=>a+pop(t),0))&&
  civic.treasury>=jointBudget.reduce((a,k)=>a+PROGRAM_COST[k],0)&&kept.length+1<=limit
   ?[{command:{type:'set-programs',priorities:jointBudget},motive:'haul-access'}]:null;
 const order=priorities.includes('roads')&&!program.length?[]:[{command:{type:'set-programs',priorities:budget},motive:'haul-access'}];
 const close=x=>x&&singleTickSupplyRules(undefined,o.meals,o.shifts,o.geographic,o.care,undefined,o.weatherFrom,o.headroom).step(x,{type:'advance'},geo).state;
 return withOreTrace(()=>{
  const control=close(b);if(!fed(control))return;
  const recentRows=(rival.informationCloses??rival.industryCloses).slice(-8);
  const historyPairs=[];
  for(let i=0;i<recentRows.length-1;i++){
    const mine=recentRows[i],job=recentRows[i+1];
    if(job.turn!==mine.turn+1||!mine.roads||!job.roads||mine.actual!==mine.needed||job.actual!==job.needed)continue;
    for(const o of mine.oreFreight){
      if(o.units!==2||!mine.liveExtraction.some(x=>x.town===o.from&&x.units===2)||
       !job.liveCraft.some(x=>x.town===o.to&&x.ore===1&&x.tools===1))continue;
      for(const t of job.toolFreight)if(t.from===o.to&&t.to!==o.from&&t.units===1)
        historyPairs.push({from:o.from,shop:o.to,receiver:t.to,mine:mine.turn,job:job.turn});
    }
  }
  const fundedJoint=civic.report.funded.includes('roads')&&civic.report.funded.includes('granary');
  const second=historyPairs.find(second=>b.turn>=second.job&&b.turn<=second.mine+3&&
       historyPairs.some(first=>first.job<second.mine&&first.from===second.from&&first.shop===second.shop&&first.receiver===second.receiver));
  if(fundedJoint&&jointOrder&&second){
    const opening=recentRows.find(r=>r.turn===second.mine-1);
    if(b.turn===second.mine+3&&opening?.priorities&&kept.length+1<=limit){
      return {queue:[{command:{type:'set-programs',priorities:opening.priorities},motive:'haul-access'},...kept]};
    }
    if(b.turn<=second.mine+2)return {queue:[...(program.length?jointOrder:[]),...kept]};
  }
  if(rival.progress.era!=='industrial')return;
  for(const route of b.routes.filter(x=>x.good==='ore'&&x.capacity>=2).sort(byId)){
   const source=get(b,route.from),shop=get(b,route.to);
   if(!source||!shop||!safe(source)||!safe(shop)||source.focus!=='food'||shop.focus!=='food'||!shop.stocks.timber||workersOf(shop)<2)continue;
   const potential=activeCropPotential(b,geo,source.tile,o.weatherFrom);

   for(const link of b.routes.filter(x=>x.from===shop.id&&x.to!==source.id&&x.load==='tools-order').sort(byId)){
    const receiver=get(b,link.to);if(!receiver||!safe(receiver)||receiver.stocks.tools!==1||receiver.focus!=='food')continue;
    const craft=x=>withSeasonalCraft({seed:x.world.seed,turn:x.turn,town:shop.id},()=>close(x));
    const paid=rival.industryCloses.at(-1);
    if(paid?.turn===b.turn&&paid.roads&&paid.liveExtraction.some(x=>x.town===source.id&&x.units===2)&&paid.oreFreight.some(x=>x.from===source.id&&x.to===shop.id&&x.units===2)){
     const after=craft(b);
     const supported=fundedJoint&&jointOrder?program.length?jointOrder:[]:order;
     if(!fed(after)||after.ledger.produced.tools<=control.ledger.produced.tools||ship(after,link.id)!==1||supported.length+kept.length+1>limit)continue;
     return {queue:[...supported,...kept],workshop:{town:shop.id,route:link.id}};
    }
   if(potential.ore<2||workersOf(source)-Math.ceil(potential.food/FARM_PER_WORKER)<2)continue;
    const recent=rival.industryCloses.slice(-6);
    const ownResidue=shop.stocks.ore===1&&recent.some((mine,i)=>{
      const next=recent[i+1];
      return next?.turn===mine.turn+1&&mine.turn>=b.turn-5&&next.turn<b.turn&&mine.roads&&next.roads&&
        mine.actual===mine.needed&&next.actual===next.needed&&
        mine.liveExtraction.some(x=>x.town===source.id&&x.units===2)&&
        mine.oreFreight.some(x=>x.from===source.id&&x.to===shop.id&&x.units===2)&&
        next.liveCraft.some(x=>x.town===shop.id&&x.ore===1&&x.tools===1)&&
        next.toolFreight.some(x=>x.from===shop.id&&x.to===receiver.id&&x.units===1);
    });
    if(source.stocks.ore!==0||(shop.stocks.ore!==0&&!ownResidue)||order.length+kept.length>limit)continue;
    for(const support of b.routes.filter(x=>x.good==='food'&&x.to===source.id&&x.from!==receiver.id&&x.from!==shop.id).sort(byId)){
     const donor=get(b,support.from);if(!donor||!safe(donor)||donor.focus!=='food'||donor.stocks.food<3*demandOf(pop(donor),geo.season(b.turn)))continue;
     const plan={from:source.id,to:shop.id,units:2,mine:2,road:route.id,direct:true,backupFrom:donor.id,backupRoad:support.id,season:b.turn+1,seed:b.world.seed};
     const first=withSpareFreight(plan,()=>close(b));
     if(!fed(first)||plan.mined!==2||ship(first,route.id)!==2||ship(first,support.id)<1||!safe(get(first,receiver.id))||
        !control.routes.every(x=>x.good!=='food'||ship(first,x.id)>=x.lastShipped))continue;
     const second=craft(first);if(!fed(second)||second.ledger.produced.tools!==1||ship(second,link.id)!==1)continue;
     delete plan.mined;
     return {queue:[...(ownResidue&&jointOrder?jointOrder:order),...kept],plan};
    }
   }
  }
 });
}
