// A saved-season action, not an automatically scheduled production bonus.
export function createFieldToolsPanel({document,snapshot,isSaved,cropLimited,commit,fieldSupplyPreview}){
 return function render(town){
  const start=snapshot();
  if(!start||town.focus!=='food'||town.stocks.tools<1||
     !start.world.era.progress.technologies.includes('field-tools')||
     !start.world.era.world.realms[0].state.base.towns.some(t=>t.id===town.id))return null;
  const limited=Boolean(cropLimited?.(start,town));
  const turn=start.world.era.world.turn;
  const wrap=document.createElement('div'),terms=document.createElement('p'),button=document.createElement('button'),status=document.createElement('p');
  terms.id='field-tools-terms';terms.className='aeon-d-note';
  terms.textContent=limited?'Land or weather already limits this farm. Keep the tool this season.':'Use one local tool for up to two extra food this season. Land and workers limit the gain. No tool is spent if all extra food would spoil.';
  button.type='button';button.className='aeon-d-btn';button.dataset.testid='field-tools-advance';
  button.textContent='Use one tool and advance';button.disabled=limited;button.setAttribute('aria-describedby',terms.id);
  status.className='aeon-d-note';status.setAttribute('role','status');
  button.addEventListener('click',async()=>{
   if(button.disabled)return;
   if(snapshot()!==start){status.textContent='The season changed. Reopen this town.';return;}
   if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
   button.disabled=true;status.textContent='';
   try{const result=await commit({type:'advance-tool-harvest',town:town.id,turn});
    if(result?.ok===false&&snapshot()===start)status.textContent=result.reason==='save'?'Could not save. No tool was spent.':result.reason;
   }finally{if(snapshot()===start)button.disabled=false;}
  });
  wrap.append(terms,button,status);
  if(!limited&&isSaved(start)&&fieldSupplyPreview){
   const job=fieldSupplyPreview(start,town.id,turn);
   if(job){
    const quote=document.createElement('p');
    quote.className='aeon-d-note';quote.dataset.testid='field-supply-forecast';quote.hidden=true;
    wrap.append(quote);
    Promise.resolve(job).then(v=>{
     if(!wrap.isConnected||snapshot()!==start||!isSaved(start)||!v?.ok||v.turn!==turn||v.town!==town.id)return;
     const gain=v.rows.find(x=>x.invested>x.ordinary);
     if(!gain)return;
     quote.textContent='If you work Materials here next season, then return to Food, this tool could raise the season '+gain.turn+' delivery to '+v.destination+' from '+gain.ordinary+' to '+gain.invested+'. No work orders are scheduled.';
     quote.hidden=false;
    }).catch(()=>{});
   }
  }
  return wrap;

 };
}
