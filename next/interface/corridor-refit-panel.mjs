export function createCorridorRefitPanel({document,snapshot,isSaved,quote,commit,forecastInput,createForecastWorker}){
 let stopPreview;
 return function render(route){
  const start=snapshot();
  if(start?.world.era.progress.objective!=='achieved'||!start.world.era.progress.technologies.includes('corridor-charter'))return null;
  const town=start.world.era.world.realms[0].state, programs=town.civic.report.funded;
  if(!programs.includes('granary')||!programs.includes('roads'))return null;
  const offer=quote(town.base,route.id)||quote(town.base,route.id,'timber');
  if(!offer)return null;
  const timber=offer.good==='timber';
  const out=document.createElement('section'),terms=document.createElement('p'),button=document.createElement('button'),status=document.createElement('p');
  out.setAttribute('aria-label','Corridor Charter');
  terms.id='corridor-refit-terms';terms.className='aeon-d-note';
  terms.textContent=timber?'Spend 2 timber and 1 ore at the origin. The road stops carrying tools and starts carrying construction timber to a town without local wood. Its path and capacity stay the same.':'Spend 2 timber and 2 tools at the farming town. This road stops carrying tools and can supply up to a two-season food reserve. Its path and capacity stay the same.';
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='corridor-refit';
  button.textContent=timber?'Refit as timber road':'Refit as food road';button.setAttribute('aria-describedby',terms.id);
  status.className='aeon-d-note';status.setAttribute('role','status');
  button.addEventListener('click',async()=>{
   if(button.disabled)return;
   if(snapshot()!==start){status.textContent='The route changed. Reopen it first.';return;}
   if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
   button.disabled=true;status.textContent='';
   try{
    const r=await commit({type:'refit-distribution-road',route:route.id,turn:town.base.turn,...(timber?{good:'timber'}:{})});
    if(r?.ok===false&&snapshot()===start)status.textContent=r.reason==='save'?'Could not save. Nothing was spent.':r.reason;
   }finally{if(snapshot()===start)button.disabled=false;}
  });
  out.append(terms);
  if(!timber&&forecastInput&&createForecastWorker){
   const compare=document.createElement('button'),answer=document.createElement('p');
   compare.type='button';compare.className='aeon-d-btn';compare.dataset.testid='food-refit-compare';
   compare.textContent='Compare next season';
   answer.className='aeon-d-note';answer.dataset.testid='food-refit-comparison';answer.setAttribute('role','status');
   compare.addEventListener('click',()=>{
    stopPreview?.();
    if(snapshot()!==start){answer.textContent='The route changed. Reopen it to compare.';return;}
    if(!isSaved(start)){answer.textContent='Save this season before comparing.';return;}
    let worker, timer, active=true;
    const stop=()=>{if(!active)return;active=false;clearTimeout(timer);worker?.terminate();compare.disabled=false;if(stopPreview===stop)stopPreview=undefined;answer.textContent='';};
    const finish=data=>{
     if(!active)return;
     stop();
     if(!out.isConnected||snapshot()!==start||!isSaved(start))return;
     const r=data?.ok&&data.comparison;
     if(!r){answer.textContent='Could not compare this road. Nothing was changed.';return;}
     if(!r.available){answer.textContent=r.reason+' Nothing was changed.';return;}
     if(r.routeId!==route.id||r.turn!==town.base.turn)return;
     const a=r.keeping,b=r.refitting;
     answer.textContent='Next season: keep the road to move '+a.roadShipment+' tools, or refit to move '+b.roadShipment+' food. Destination food: '+a.destinationFood+' if kept, '+b.destinationFood+' if refitted. Meals: '+a.served+' of '+a.needed+' if kept, '+b.served+' of '+b.needed+' if refitted. Nothing was changed.';
    };
    compare.disabled=true;answer.textContent='Comparing…';stopPreview=stop;
    try{
     worker=createForecastWorker();worker.onmessage=({data})=>finish(data);worker.onerror=()=>finish(null);
     timer=setTimeout(()=>finish(null),12000);
     worker.postMessage({kind:'food-corridor-refit',anchor:forecastInput(),route:route.id,turn:town.base.turn});
    }catch{finish(null);}
   });
   out.append(compare,answer);
  }
  out.append(button,status);return out;
 };
}
