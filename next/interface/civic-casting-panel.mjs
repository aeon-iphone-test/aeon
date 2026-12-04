// Existing town sheet only. Commands go through the game's authoritative saved transaction.
const TITLE='[data-testid="town-sheet-title"]';
const GROUP='[role="group"][aria-label^="Labor focus"]';
const OWN='[data-civic-casting]';
export function createCivicCastingPanel({document,plan,commit,isSaved}) {
  let port, observer, busy=false;
  const owned=(snapshot,town)=>snapshot?.world.era.world.realms[0]?.state.base.towns.find(t=>t.id===town);
  function redraw(){
    const target=Number(document.querySelector(TITLE)?.dataset.constructionTown);
    const group=document.querySelector(GROUP);
    const state=port?.snapshot(),town=owned(state,target);
    const available=state?.world.era.progress.technologies.includes('paired-casting');
    if(!town||!group||!available){document.querySelectorAll(OWN).forEach(n=>n.remove());return;}
    let block=group.parentElement?.querySelector(OWN);
    if(!block){
      block=document.createElement('section');block.dataset.civicCasting='true';
      block.setAttribute('aria-label','Paired Casting in this town');
      const button=document.createElement('button');button.type='button';button.className='aeon-d-btn';
      button.dataset.testid='civic-cast-once';button.textContent='Cast two tools and advance';
      const status=document.createElement('p');status.dataset.testid='civic-cast-status';status.setAttribute('role','status');
      block.append(button,status);group.insertAdjacentElement('afterend',block);
      button.addEventListener('click',async()=>{
        const active=Number(document.querySelector(TITLE)?.dataset.constructionTown);
        const blockInSheet=document.querySelector(GROUP)?.parentElement?.querySelector(OWN);
        if(busy||button.disabled||!block.isConnected||blockInSheet!==block||active!==Number(block.dataset.town)||!isSaved())return;
        if(!plan(port.snapshot(),active).ok)return;
        busy=true;button.disabled=true;
        try{await commit(active);}finally{busy=false;redraw();}
      });
    }
    block.dataset.town=String(town.id);
    const quote=plan(state,town.id);
    const status=block.querySelector('[data-testid="civic-cast-status"]'),button=block.querySelector('[data-testid="civic-cast-once"]');
    const terms='This season: 1 ore, 3 timber and 2 workers make 2 tools. The whole world advances.';
    const ordinary=quote.ok?quote.ordinary:null;
    const comparison=ordinary&&Number.isSafeInteger(quote.farmFood)
      ? ` Local work before deliveries: Paired Casting grows ${quote.farmFood} food; ordinary Craft makes ${ordinary.tools} ${ordinary.tools===1?'tool':'tools'} and grows ${ordinary.craftFood} food.`
      : '';
    const text=busy?'Casting…':!quote.ok?quote.reason:!isSaved()?'Save before casting.':terms+comparison;
    if(status.textContent!==text)status.textContent=text;
    if(button.disabled!==(busy||!quote.ok||!isSaved()))button.disabled=busy||!quote.ok||!isSaved();
  }
  return Object.freeze({bind(next){
    port=next;
    if(!observer&&typeof MutationObserver==='function'){
      observer=new MutationObserver(redraw);observer.observe(document.body,{childList:true,subtree:true});
    }
    redraw();
  }});
}
