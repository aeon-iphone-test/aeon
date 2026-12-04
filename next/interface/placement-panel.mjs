// A domestic proposal. Saving invokes the same validated command as native play.
export function createPlacementPanel({document,snapshot,isSaved,quote,commit}){
 return function render(town){
  const start=snapshot();
  if(start?.world.era.progress.objective!=='achieved')return null;
  const base=start.world.era.world.realms[0].state.base;
  const candidates=base.towns.map(source=>quote(base,source.id,town.id)).filter(Boolean);
  if(!candidates.length)return null;
  const wrap=document.createElement('section'),terms=document.createElement('p'),label=document.createElement('label');
  const select=document.createElement('select'),button=document.createElement('button'),status=document.createElement('p');
  wrap.setAttribute('aria-label','Regional work placement');
  terms.className='aeon-d-note';terms.id='work-placement-terms';
  label.textContent='Offer work to a resident of ';
  select.dataset.testid='work-placement-source';label.append(select);
  for(const [index,plan] of candidates.entries()){
   const item=document.createElement('option');item.value=String(index);item.textContent=plan.a.name;select.append(item);
  }
  select.value='0';
  const update=()=>{const plan=candidates[Number(select.value)];if(plan)terms.textContent='One adult moves to '+plan.b.name+'. '+plan.a.name+' spends '+plan.food+' food for travel. Both towns have enough food in stock for the next meal. No season advances.';};
  update();select.addEventListener('change',update);
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='accept-work-placement';
  button.textContent='Approve work placement';button.setAttribute('aria-describedby',terms.id);
  status.className='aeon-d-note';status.setAttribute('role','status');
  button.addEventListener('click',async()=>{
   if(button.disabled)return;
   if(snapshot()!==start){status.textContent='The town changed. Reopen it first.';return;}
   if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
   const plan=candidates[Number(select.value)];if(!plan)return;
   button.disabled=true;select.disabled=true;status.textContent='';
   try{
    const response=await commit({type:'accept-work-placement',from:plan.a.id,to:plan.b.id,turn:base.turn});
    if(response?.ok===false&&snapshot()===start)status.textContent=response.reason==='save'?'Could not save. No one moved.':response.reason;
   }finally{if(snapshot()===start){button.disabled=false;select.disabled=false;}}
  });
  wrap.append(label,terms,button,status);return wrap;
 };
}
