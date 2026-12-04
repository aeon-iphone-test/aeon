import {diversifiedSupplyProgress} from '../gameplay/era-year-evidence.mjs';
// One small section inside the existing Chronicle. Nothing changes the game until a saved action succeeds.
const paths=[
 {id:'domestic-investment',name:'Domestic investment',hint:'Deliver tools to a crowded town. Spend two tools and two timber there on housing.'},
 {id:'diversified-supply',name:'Diversified supply',hint:'Keep access to both rivals and buy different goods from each through paid trade.'},
];
const followUps=[
 {id:'local-resilience',name:'Local resilience',hint:'Keep everyone fed for four seasons. Haul timber to an inhabited town, then spend it on housing there.'},
];
const allPaths=[...paths,...followUps];
export function createMandatePanel({document,snapshot,isSaved,commit,settledFrames}){
 return function render(){
  const start=snapshot();
  if(start?.world.era.progress.objective!=='achieved')return null;
  const journal=start.chronicle,m=journal?.mandate;
  if(m?.stage==='sandbox')return null;
  const turn=start.world.era.world.turn;
  const section=document.createElement('section');section.setAttribute('aria-label','Campaign goal');
  const heading=document.createElement('h4');heading.textContent='After Commonwealth';section.append(heading);
  const status=document.createElement('p');status.className='aeon-d-note';status.setAttribute('role','status');
  const buttons=[];let confirmChange=false;
  function button(command,label){
   const b=document.createElement('button');b.type='button';b.className='aeon-d-btn';b.textContent=label;b.dataset.testid=command.path??command.type;
   buttons.push(b);section.append(b);
   let keep;
   if(command.type==='recharter-campaign-mandate'){
    keep=document.createElement('button');keep.type='button';keep.className='aeon-d-btn';
    keep.textContent='Keep current goal';keep.dataset.testid='cancel-recharter';keep.hidden=true;
    buttons.push(keep);section.append(keep);
    keep.addEventListener('click',()=>{
     if(keep.hidden||keep.disabled)return;
     confirmChange=false;keep.hidden=true;b.textContent=label;
     status.textContent='Current goal kept. No save was changed.';b.focus?.();
    });
   }
   b.addEventListener('click',async()=>{
    if(b.disabled)return;
    if(snapshot()!==start){status.textContent='The campaign changed. Reopen the Chronicle.';return;}
    if(!isSaved(start)){status.textContent='Save the current season, then try again.';return;}
    if(command.type==='recharter-campaign-mandate'&&!confirmChange){
     confirmChange=true;b.textContent='Confirm new goal';keep.hidden=false;
     status.textContent='Earlier seasons will not count. Your towns, resources and world stay the same. Tap Confirm new goal to continue.';
     return;
    }
    buttons.forEach(x=>x.disabled=true);status.textContent='';
    try{const r=await commit({...command,turn});
     if(r?.ok===false&&snapshot()===start)status.textContent=r.reason==='save'?'Could not save. Your campaign goal did not change.':r.reason;
    }finally{if(snapshot()===start)buttons.forEach(x=>x.disabled=false);}
   });
  }
  function note(value){const p=document.createElement('p');p.className='aeon-d-note';p.textContent=value;section.append(p);}
  if(!m){
   note('Choose one goal for this campaign. Only results from seasons after your choice count. Both goals require four fully fed seasons.');
   for(const path of paths){note(path.hint);button({type:'choose-campaign-mandate',path:path.id},path.name);}
  }else{
   const selected=allPaths.find(p=>p.id===m.path);
   if(!selected)return null;
   if(m.stage==='finished'){
    note(selected.name+' complete. Export a backup to keep this achievement. Your world and towns carry forward.');
    if(journal.mandateCanFollowUp){
     note('Choose a follow-up goal. Only closed seasons after this choice count.');
     for(const path of followUps){note(path.hint);button({type:'choose-campaign-mandate',path:path.id},path.name);}
    }
    button({type:'continue-campaign-sandbox'},'Continue as sandbox');
   }else{
    note(selected.name+' · Chosen in Season '+m.chosenAt+'. '+selected.hint);
    let total=0;
    for(let i=journal.rows.length-1;i>=0;i--){
     const r=journal.rows[i];
     if(r.turn<=m.chosenAt||!r.commonwealth||r.needed<=0||r.actual!==r.needed)break;
     total++;
    }
    note(Math.min(4,total)+'/4 fully fed seasons after choice.');
    if(m.path==='diversified-supply'){
     const rows=journal.rows.filter(r=>r.turn>m.chosenAt);
     const frames=settledFrames?.(start);
     const aligned=rows.map(row=>frames?.find(x=>x.season===row.turn));
     if(!rows.length||aligned.every(Boolean)){
      const evidence=rows.length?diversifiedSupplyProgress(rows,aligned):null;
      if(!rows.length||evidence){
       const goods=(evidence?.goods??[]).map(g=>g==='wood'?'timber':g);
       const realms=(evidence?.partners??[]).map(id=>start.world.era.world.realms.find(r=>r.id===id)?.name??'Realm '+id);
       const count=list=>Math.min(2,list.length)+'/2'+(list.length?' ('+list.join(', ')+')':'');
       note('In the current fully fed streak since choosing: '+count(goods)+' goods and '+count(realms)+' suppliers. Earlier deals do not count.');
      }
     }
    }
    if(m.after)note('First goal completed: '+(paths.find(p=>p.id===m.after.path)?.name??m.after.path)+'.');
    if(journal.mandateCanFinish){
     note('Finish now to save this result. Advancing may move the qualifying evidence out of the four-season window.');
     button({type:'finish-campaign-mandate'},'Finish campaign goal');
    }else if(m.ready)note('The evidence qualifies, but there are unclosed orders. Closing another season may change eligibility.');
    if(journal.mandateCanRecharter){
     const alternative=paths.find(p=>p.id!==m.path);
     if(alternative)button({type:'recharter-campaign-mandate',path:alternative.id},'Change goal to '+alternative.name);
    }else if(m.previous)note('Previously pursued: '+(paths.find(p=>p.id===m.previous.path)?.name??m.previous.path)+'. This goal has been changed once.');
   }
  }
  section.append(status);return section;
 };
}
