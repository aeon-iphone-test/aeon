import {demandOf,singleTickSupplyRules,toolDispatchProblem,workersOf} from '../gameplay/depth.mjs';
import {adminSlots,PROGRAM_COST} from '../gameplay/region.mjs';
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
import {withIndustrialOrder} from '../gameplay/industrial-order-scope.mjs';
import {fieldUseCandidate,fieldUseSettled} from './rival-field-use.mjs';
import {depthGeography as geo} from './depth-geography.mjs';

const pop=t=>t.youth+t.adults+t.elders;
const find=(b,id)=>b.towns.find(t=>t.id===id);
const moves=(b,road)=>b.routes.find(r=>r.id===road)?.lastShipped??0;
const fed=b=>readOreTrace(b.ledger).length===b.towns.length&&readOreTrace(b.ledger).every(t=>t.mealUnmet===0)&&b.ledger.deaths===0;
const close=(b,o,work,paired=false,cmd={type:'advance'})=>{
 const i=singleTickSupplyRules(work,o.meals,true,o.geographic,o.care,paired?work:undefined,o.weatherFrom,o.headroom).step(b,cmd,geo);
 return i.ok?i.state:null;
};

export function planIndustrialDelivery(base,opts,shopId){
 if(base.towns.length<3)return;
 const season=geo.season(base.turn),next=geo.season(base.turn+1);
 return withOreTrace(()=>{
  for(const route of base.routes){
   if(route.load!=='tools-order'||route.good!=='tools'||toolDispatchProblem(base,route.id)||shopId!==undefined&&route.from!==shopId)continue;
   const shop=find(base,route.from),primary=find(base,route.to);
   if(!shop||!primary||shop.stocks.ore<1||shop.stocks.timber<3||workersOf(shop)<2||
      shop.stocks.food<demandOf(pop(shop),season)+demandOf(pop(shop),next)||primary.focus!=='food'||primary.stocks.tools!==1)continue;
   const standard=close(base,opts,shop.id);
   if(!standard||!fed(standard)||moves(standard,route.id)!==1)continue;
   for(const older of base.routes){
    const other=find(base,older.to);
    if(!other||other.housing<20||other.focus!=='food'||other.stocks.tools!==1||older.load!=='tools-order'||
       older.from!==route.from||older.id>=route.id||older.to===route.to)continue;
    const permits={road:older.id,to:older.to,seed:base.world.seed,turn:base.turn,route:route.id,shop:shop.id,primary:primary.id};
    const paired=withIndustrialOrder(permits,()=>close(base,opts,shop.id,true,{type:'advance',toolDispatch:route.id}));
    if(!paired||!fed(paired)||paired.ledger.produced.tools!==standard.ledger.produced.tools+1||
       moves(paired,older.id)!==1||moves(paired,route.id)!==1||
       standard.routes.some(r=>r.good==='food'&&moves(paired,r.id)<r.lastShipped))continue;
    // An order is useful only if both recipients can really spend it on separate feasible work.
    let state=paired;const useful=new Set();
    for(let j=0;j<4;j++){
     const f=fieldUseCandidate(state,opts);
     if(f&&(f.town===primary.id||f.town===other.id)&&!useful.has(f.town)){
      const applied=close(state,opts,undefined,false,{type:'advance',harvestTown:f.town});
      if(!applied||!fed(applied)||!fieldUseSettled(applied,f))break;
      useful.add(f.town);state=applied;
      if(useful.size===2)return permits;
     } else{
      state=close(state,opts);if(!state||!fed(state))break;
     }
    }
   }
  }
 });
}
export function fundIndustrialDelivery(world,id,q,limit,opts){
 const {base,civic}=world.realms[id-1].state,p=planIndustrialDelivery(base,opts);
 if(!p||q.some(x=>x.command.town!==undefined&&[p.shop,p.primary,p.to].includes(x.command.town)&&
    !(x.command.town===p.shop&&x.command.type==='set-focus'&&x.motive==='productive-land')))return q;
 const prior=q.findIndex(x=>x.command.type==='set-programs');
 if(q.filter(x=>x.command.type==='set-programs').length>1)return q;
 const policies=prior>=0?q[prior].command.priorities:civic.priorities;
 if(policies.includes('roads'))return q;
 if(policies.length>=adminSlots(base.towns.reduce((n,t)=>n+pop(t),0))||
    civic.treasury<policies.reduce((n,x)=>n+PROGRAM_COST[x],PROGRAM_COST.roads))return q;
 const item={command:{type:'set-programs',priorities:[...policies,'roads']},motive:'haul-access'};
 return prior>=0?q.map((x,i)=>i===prior?item:x):q.length<limit?[...q,item]:q;
}
export function validateIndustrialDelivery(before,after,p){
 const a=find(before.base,p.shop),b=find(after.base,p.shop);
 return after.civic.report.funded.includes('roads')&&after.base.turn===p.turn+1&&
  after.base.ledger.produced.tools>=2&&moves(after.base,p.road)===1&&moves(after.base,p.route)===1&&
  a.stocks.ore-b.stocks.ore===1&&a.stocks.timber-b.stocks.timber===3&&after.base.ledger.deaths===0;
}
