// Quote existing seasonal production rules for both choices without submitting an order.
export function describeWorkshopMealChoices(base,id,quote){
 const current=base.towns.find(x=>x.id===id&&x.focus==='craft');
 if(!current||typeof quote!=='function')return null;
 function option(enabled){
  const {guardMeals:_,...town}=current;
  const variant={...base,towns:base.towns.map(t=>t===current?(enabled?{...town,guardMeals:true}:town):t)};
  return quote(variant,id);
 }
 const ordinary=option(false),guarded=option(true);
 if(!ordinary||!guarded)return null;
 const short=q=>Math.max(0,q.meals-q.storedFood-q.craftFood);
 if(ordinary.tools===guarded.tools&&short(ordinary)===short(guarded))return null;
 const name=q=>{const missing=short(q);return q.tools+' '+(q.tools===1?'tool':'tools')+' and '+(missing?missing+(missing===1?' meal short':' meals short'):'local meals covered');};
 return 'Local estimate before deliveries: ordinary Craft, '+name(ordinary)+'; meal reserve, '+name(guarded)+'.';
}
// This is a town-level domestic labor policy; it does not change foreign trade preferences.
export function createWorkshopReservePanel({document,snapshot,isSaved,commit,quote}){
 return function render(town){
  const start=snapshot();
  if(start?.world.era.progress.objective!=='achieved')return null;
  const current=start.world.era.world.realms[0].state.base.towns.find(x=>x.id===town.id);
  if(current?.focus!=='craft')return null;
  const enabled=current.guardMeals===true;
  const wrap=document.createElement('section'),terms=document.createElement('p'),button=document.createElement('button'),status=document.createElement('p');
  wrap.setAttribute('aria-label','Workshop meal reserve');
  terms.id='workshop-meal-reserve-terms';terms.className='aeon-d-note';
  terms.textContent=enabled?'Meals take priority here. Turn the reserve off to use Paired Casting.':'Keep enough workers farming to cover the local meal when possible. This may make fewer tools.';
  const comparison=describeWorkshopMealChoices(start.world.era.world.realms[0].state.base,current.id,
    quote&&((base,id)=>quote(start,base,id)));
  if(comparison)terms.textContent+=' '+comparison;
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='workshop-meal-reserve';
  button.textContent=enabled?'Turn off meal reserve':'Protect workshop meals';
  button.setAttribute('aria-describedby',terms.id);
  status.className='aeon-d-note';status.setAttribute('role','status');
  button.addEventListener('click',async()=>{
   if(button.disabled)return;
   if(snapshot()!==start){status.textContent='The season changed. Reopen the town.';return;}
   if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
   button.disabled=true;status.textContent='';
   try{
    const r=await commit({type:'set-workshop-meal-reserve',town:current.id,enabled:!enabled});
    if(r?.ok===false&&snapshot()===start)status.textContent=r.reason==='save'?'Could not save. The meal reserve did not change.':r.reason;
   }finally{if(snapshot()===start)button.disabled=false;}
  });
  wrap.append(terms,button,status);return wrap;
 };
}
