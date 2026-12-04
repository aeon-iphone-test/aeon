export function createOreRoadPanel({document,snapshot,isSaved,forecastInput,makeWorker,watchRemoval=fn=>{
 const watcher=new MutationObserver(fn);watcher.observe(document.body,{childList:true,subtree:true});
 return ()=>watcher.disconnect();
}}){
 let cancelLast,descriptionCount=0;
 return (road,base)=>{
  const start=snapshot();
  const from=base.towns.find(t=>t.id===road.from),to=base.towns.find(t=>t.id===road.to);
  if(!start||road.good!=='ore'||road.capacity<=0||from?.focus!=='food'||to?.focus!=='craft'||!to.guardMeals)return null;
  const box=document.createElement('div'),button=document.createElement('button'),message=document.createElement('p'),description=document.createElement('p');
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='ore-road-compare';button.textContent='Compare Reserve Work';
  message.className='aeon-d-note';message.dataset.testid='ore-road-result';message.setAttribute('role','status');
  description.id='ore-road-compare-description-'+(++descriptionCount);
  description.className='aeon-d-note';
  description.textContent='Compares one season of Reserve Work at the source town, then switching back to Food for the second, with keeping both towns’ current assignments.';
  button.setAttribute('aria-describedby',description.id);
  box.append(button,message,description);
  button.addEventListener('click',()=>{
   cancelLast?.();
   if(!box.isConnected||snapshot()!==start||!isSaved(start)){
    message.textContent='Save and reopen this road to compare.';return;
   }
   let live=true,worker,timer,stopWatching;
   const cancel=()=>{
    if(!live)return;
    live=false;clearTimeout(timer);stopWatching?.();worker?.terminate();button.disabled=false;
    if(cancelLast===cancel)cancelLast=undefined;
   };
   const finish=data=>{
    if(!live)return;
    cancel();
    if(!box.isConnected||snapshot()!==start||!isSaved(start))return;
    const r=data?.ok&&data.comparison;
    if(!r?.ok){message.textContent=(r?.reason??'Could not compare this road.')+' Nothing changed.';return;}
    if(r.turn!==base.turn||r.route!==road.id||!Number.isSafeInteger(r.firstCloseOre)||!Number.isSafeInteger(r.twoCloseTools)){
     message.textContent='The preview no longer matches this road. Nothing changed.';return;
    }
    const delta=n=>n>0?'+'+n:String(n);
    message.textContent='Preview: '+delta(r.firstCloseOre)+' ore delivered next season, '+delta(r.twoCloseTools)+
     (Math.abs(r.twoCloseTools)===1?' tool':' tools')+' made at the destination workshop over two seasons. '+(r.mealsProtected?'No additional missed meals or lower health in this comparison.':'Meals or health may worsen.')+' Nothing changed.';
   };
   cancelLast=cancel;button.disabled=true;message.textContent='Comparing two seasons…';
   try{
    worker=makeWorker();
    worker.onmessage=({data})=>finish(data);worker.onerror=()=>finish(null);
    stopWatching=watchRemoval(()=>{if(!box.isConnected||snapshot()!==start){cancel();message.textContent='';}});
    timer=setTimeout(()=>finish(null),12000);
    worker.postMessage({kind:'ore-road-work',anchor:forecastInput(),route:road.id,turn:base.turn});
   }catch{finish(null);}
  });
  return box;
 };
}
