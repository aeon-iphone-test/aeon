import {readOreTrace,withOreTrace} from '../gameplay/ore-work-trace.mjs';
const unavailable=reason=>Object.freeze({ok:false,reason});
const baseOf=g=>g.snapshot().world.era.world.realms[0].state.base;
const command=(g,c)=>{const r=g.submit(c);if(!r.ok)throw Error(r.reason);return r;};
function forecast(game,id){
 const state=baseOf(game);
 const lane=state.routes.find(r=>r.id===id&&r.good==='ore'&&r.capacity>0);
 if(!lane)return unavailable('Choose an open Ore road.');
 const from=state.towns.find(t=>t.id===lane.from),to=state.towns.find(t=>t.id===lane.to);
 if(from?.focus!=='food'||to?.focus!=='craft'||!to.guardMeals)
   return unavailable('Choose an Ore road from Food to a Craft town with meal reserve.');
 return {from,to};
}
function arm(g,route,changes){
 const pre=forecast(g,route);
 if(pre.ok===false)return pre;
 const {from,to}=pre;
 if(changes)command(g,{type:'set-focus',town:from.id,focus:'reserve-work'});
 const rows=[];
 for(let i=0;i<2;i++){
  const r=command(g,{type:'advance'}),s=baseOf(g);
  const lane=s.routes.find(x=>x.id===route),trace=readOreTrace(s.ledger);
  const dest=trace.find(t=>t.town===to.id);
  if(!lane||!dest||trace.length!==s.towns.length)return unavailable('No complete route evidence.');
  rows.push(Object.freeze({turn:s.turn,shipped:lane.lastShipped,oreUsed:Math.max(0,dest.oreBefore-dest.oreAfterWork),
   toolsMade:Math.max(0,dest.toolsAfterWork-dest.toolsBefore),meals:Object.freeze(trace.map(t=>Object.freeze({town:t.town,missed:t.mealUnmet,health:s.towns.find(x=>x.id===t.town).health})))}));
  if(i===0&&changes)command(g,{type:'set-focus',town:from.id,focus:from.focus});
 }
 return Object.freeze(rows);
}
export function compareOreRoad(anchor,route,turn,resume){
 if(typeof anchor!=='string'||!Number.isSafeInteger(route)||route<1||anchor.length>8*1024*1024||!Number.isSafeInteger(turn)||turn<0||typeof resume!=='function')
  return unavailable('Invalid saved season or road.');
 return withOreTrace(()=>{try{
  const first=resume(anchor);
  if(baseOf(first).turn!==turn)return unavailable('The saved season changed.');
  const a=arm(first,route,false);
  if(!Array.isArray(a))return a;
  const b=arm(resume(anchor),route,true);
  if(!Array.isArray(b))return b;
  const mealsProtected=b.every((r,i)=>r.meals.length===a[i].meals.length&&r.meals.every(m=>
   a[i].meals.some(x=>x.town===m.town&&m.missed<=x.missed&&m.health>=x.health)));
  return Object.freeze({ok:true,route,turn,firstCloseOre:b[0].shipped-a[0].shipped,
   twoCloseTools:b.reduce((n,x,i)=>n+x.toolsMade-a[i].toolsMade,0),mealsProtected,baseline:a,reserveWork:b});
 }catch{return unavailable('Could not compare this saved season.');}});
}
