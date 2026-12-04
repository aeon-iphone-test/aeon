import {depthRules,demandOf,workersOf} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth.mjs';
import {housingProjectSiteProblem} from './tool-housing-projects.mjs';
import {legal} from '../gameplay/polity.mjs';
const people=t=>t.youth+t.adults+t.elders;
const adultsOk=t=>t.health>=75&&!t.warnings.includes('hunger');
export function orderWorkshopRuns(base,t,route){
 const to=base.towns.find(x=>x.id===route?.to);
 if(!route||!t||route.from!==t.id||route.load!=='tools-order'||!to||
    !adultsOk(t)||!adultsOk(to)||housingProjectSiteProblem(to)!==null||
    t.housing-people(t)<2||t.focus==='craft'||to.stocks.tools>=2)return 0;
 const need=demandOf(people(t),geo.season(base.turn))+demandOf(people(t),geo.season(base.turn+1));
 if(t.stocks.food<need)return 0;
 const runs=Math.min(Math.floor(workersOf(t)/2),t.stocks.ore,t.stocks.timber);
 return runs>0&&runs<=2-to.stocks.tools?runs:0;
}
export function fundOrder(w,realm,queue){
 const base=w.realms[realm-1].state.base;
 const choices=[];
 for(const to of base.towns){
  const haveFood=to.stocks.food>=demandOf(people(to),geo.season(base.turn))||
   queue.some(p=>p.command.type==='set-focus'&&p.command.town===to.id&&p.command.focus==='food');
  if(!haveFood||!adultsOk(to)||housingProjectSiteProblem(to)!==null||to.stocks.tools>=2||
     base.routes.some(r=>r.to===to.id&&r.load==='tools-order'))continue;
  for(const from of base.towns){
   if(from.id===to.id||base.routes.some(r=>r.from===from.id&&r.to===to.id)||
      !adultsOk(from)||from.stocks.ore<2-to.stocks.tools||from.stocks.timber<2-to.stocks.tools)continue;
   const command={type:'open-route',from:from.id,to:to.id,good:'tools',funding:'beneficiary',load:'tools-order'};
   const outcome=legal(w,realm,command)===null&&depthRules.step(base,command,geo);
   if(!outcome?.ok)continue;
   const route=outcome.state.routes.at(-1);
   if(!orderWorkshopRuns(base,from,route))continue;
   choices.push({command,route});
  }
 }
 choices.sort((a,b)=>a.route.cost-b.route.cost||a.route.to-b.route.to||a.route.from-b.route.from);
 return choices[0]?.command;
}
export function addInSpareOrNoop(queue,item,limit,priorities){
 if(queue.length<limit)return [...queue,item];
 const k=queue.findIndex(x=>x.command.type==='set-programs'&&
   x.command.priorities.length===priorities.length&&x.command.priorities.every((p,i)=>p===priorities[i]));
 return k<0?queue:queue.map((x,i)=>i===k?item:x);
}
