import {guardedOreOrders} from '../gameplay/guarded-ore-circuit.mjs';

/** Reopen a trusted worker result only against the exact active input and one-season receipt. */
export function reopenGuardedOrePreview(current,command,preview,resume){
 const fail=reason=>({ok:false,reason});
 if(!preview?.ok||preview.anchor!==current.checkpoint()||preview.road!==command.road||preview.turn!==command.turn)
  return fail('This ore preview is stale. Preview this season again.');
 if(typeof preview.checkpoint!=='string'||preview.receipt?.turn!==command.turn+1)
  return fail('The ore preview returned an invalid save.');
 const staged=resume(preview.checkpoint);
 const old=current.snapshot().world.era.world,now=staged.snapshot().world.era.world;
 const base=now.realms[0].state.base;
 const route=base.routes.find(x=>x.id===command.road&&x.good==='ore');
 if(old.turn!==command.turn||old.seed!==now.seed||now.turn!==command.turn+1||!route||
    preview.receipt.ore!==route.lastShipped||preview.receipt.tools!==base.ledger.produced.tools||
    preview.receipt.meals!==base.ledger.consumed.food||
    staged.checkpoint()!==preview.checkpoint)
  return fail('The ore preview did not match the current world.');
 return {ok:true,staged};
}
export function createGuardedOrePanel({document,snapshot,isSaved,preview,commit}){
 const el=(tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n;};
 const button=(txt,id)=>{const n=el('button',txt);n.type='button';n.className='aeon-d-btn';n.dataset.testid=id;return n;};
 function render(road,s){
  if(!s||road.good!=='ore')return null;
  const cmd={type:'advance-guarded-ore-circuit',road:road.id,turn:s.world.era.world.turn};
  if(!guardedOreOrders(s,cmd).ok)return null;
  const shell=el('section'),status=el('p','Preview one season of guarded mine and workshop shifts.');
  shell.setAttribute('aria-label','Guarded ore circuit');
  status.setAttribute('role','status');
  const check=button('Preview guarded shifts','ore-circuit-preview'),go=button('Advance with these shifts','ore-circuit-commit');
  const fresh=()=>shell.isConnected&&snapshot()===s&&isSaved(s);
  check.disabled=!isSaved(s);go.disabled=true;
  let approved=null,running=false,sequence=0;
  check.addEventListener('click',async()=>{
   if(running||!fresh())return;
   const run=++sequence; approved=null;go.disabled=true;check.disabled=true;running=true;
   status.textContent='Checking one season…';
   try{
    const report=await preview(cmd,s);
    if(run!==sequence||!fresh())return;
    if(!report?.ok){status.textContent=report?.reason??'Preview was unavailable.';return;}
    approved=report;go.disabled=false;
    status.textContent=`Mine: ${report.receipt.choices.mine}. Workshop: ${report.receipt.choices.workshop}. ${report.receipt.ore} ore shipped; ${report.receipt.tools} tools made; ${report.receipt.meals} meals served.`;
   }catch{
    if(fresh())status.textContent='Preview was unavailable.';
   }finally{running=false;check.disabled=!fresh();}
  });
  go.addEventListener('click',async()=>{
   if(running||!fresh()||!approved)return;
   const plan=approved;approved=null;sequence++;running=true;check.disabled=go.disabled=true;
   try{
    const result=await commit(cmd,plan);
    if(fresh())status.textContent=result.ok?'Season advanced and saved.':result.reason;
   }catch{
    if(fresh())status.textContent='The season was not saved.';
   }finally{running=false;check.disabled=!fresh();}
  });
  shell.append(status,check,go);return shell;
 }
 return {render};
}
