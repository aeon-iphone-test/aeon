// Route-sheet action only, in the opt-in private dispatch map.
export function createToolDispatchPanel({document,snapshot,isSaved,problem,commit}){
  function render(route,state){
    if(problem(state,route.id)!==null)return null;
    const original=snapshot(), wrapper=document.createElement('div');
    const text=document.createElement('p');
    text.className='aeon-d-note';
    text.textContent='Prefers this road for the next season only. Tools, road capacity and reserves still limit delivery.';
    text.id='tool-dispatch-terms';
    const button=document.createElement('button');
    button.type='button'; button.className='aeon-d-btn';
    button.dataset.testid='tool-dispatch-advance';
    button.setAttribute('aria-describedby',text.id);
    const guidance=document.createElement('p');
    guidance.className='aeon-d-note';
    guidance.setAttribute('role','status');
    button.textContent='Prioritize tools and advance';
    button.addEventListener('click',async()=>{
      if(button.disabled)return;
      if(snapshot()!==original){guidance.textContent='The season changed. Reopen this road.';return;}
      if(!isSaved(original)){guidance.textContent='Save the current season, then try again.';return;}
      guidance.textContent='';
      button.disabled=true;
      try {await commit(route.id);}
      finally {if(snapshot()===original&&isSaved(original))button.disabled=false;}
    });
    wrapper.append(text,button,guidance);
    return wrapper;
  }
  return {render};
}
