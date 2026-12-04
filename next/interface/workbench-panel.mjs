export function createWorkbenchPanel({document,snapshot,isSaved,workers,commit}){
 return function render(town){
  const start=snapshot();
  if(!start||!start.world.era.world.realms[0].state.base.towns.some(t=>t.id===town.id))return null;
  const wrap=document.createElement('div'),terms=document.createElement('p');
  terms.className='aeon-d-note';terms.id='workbench-terms';
  if(town.workbench===true){
   terms.textContent='Workbench installed. With one worker on Craft, each batch uses 1 ore and 1 timber for 1 tool.';
   wrap.append(terms);return wrap;
  }
  if(!start.world.era.progress.technologies.includes('workbench-plans')||town.focus!=='craft'||workers(town)!==1)return null;
  terms.textContent='Build once for 1 ore and 1 timber. Then one worker on Craft can make a tool from 1 ore and 1 timber each season.';
  const button=document.createElement('button'),status=document.createElement('p');
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='build-workbench';
  button.textContent='Build workbench';button.setAttribute('aria-describedby',terms.id);
  status.className='aeon-d-note';status.setAttribute('role','status');
  button.addEventListener('click',async()=>{
   if(button.disabled)return;
   if(snapshot()!==start){status.textContent='The town changed. Reopen it first.';return;}
   if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
   button.disabled=true;status.textContent='';
   try{const response=await commit({type:'build-workbench',town:town.id});
    if(response?.ok===false&&snapshot()===start)status.textContent=response.reason==='save'?'Could not save. Nothing was spent.':response.reason;
   }finally{if(snapshot()===start)button.disabled=false;}
  });
  wrap.append(terms,button,status);return wrap;
 };
}

// Read-only preparation, not part of the research or construction authorization gate.
export function describeWorkbenchOpportunity(era,workers){
 const towns=era?.world?.realms?.find(r=>r.id===1)?.state?.base?.towns;
 if(!Array.isArray(towns))return null;
 const single=towns.filter(t=>workers(t)===1&&!t.workbench);
 if(!single.length)return 'No unbuilt town has exactly one available worker now. Plans can wait until you have a town that can use them.';
 const stocked=single.filter(t=>t.stocks.ore>=1&&t.stocks.timber>=1);
 const ready=stocked.filter(t=>t.focus==='craft');
 if(ready.length)return ready.length+(ready.length===1?' town can':' towns can')+' start a workbench now if you learn these plans.';
 if(stocked.length)return 'A one-worker town has the materials. Set it to Craft before building.';
 return 'A one-worker town qualifies by workforce, but needs 1 local ore and 1 local timber to build.';
}
