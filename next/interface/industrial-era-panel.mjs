import {informationScore,endingNames} from '../gameplay/information-score.mjs';
// In the existing Campaign and town panels only. The caller supplies engine quotes,
// a disposable forecast and the existing verified save transaction.
export function createIndustrialEraPanel({document,snapshot,isSaved,researchProblem,preview,commit,previewInformation}) {
 const make=(tag,txt='')=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n;};
 const button=(txt,id)=>{const n=make('button',txt);n.type='button';n.className='aeon-d-btn';n.dataset.testid=id;return n;};
 const status=()=>{const n=make('p');n.setAttribute('role','status');return n;};
 const era=s=>s.world.era;
 const hasTech=s=>era(s).progress.technologies.includes('industrial-logistics');
 const fresh=(s,block)=>block.isConnected&&snapshot()===s&&isSaved(s);
 const house=(label)=>{const block=make('section');block.setAttribute('aria-label',label);block.append(make('h3',label));return block;};
 function research(s){
  if(!s?.chronicle||era(s).progress.objective!=='achieved')return null;
  const block=house('Industrial Logistics'),out=status();block.append(out);
  if(hasTech(s)){
   if(era(s).progress.era==='information'){
    out.textContent='Information era reached. The campaign continues with your existing towns and routes.';
    const score=informationScore(s);
    if(score){
     const summary=house('Campaign scorecard');
     const row=(title,value)=>{const p=make('p',title+': '+value);summary.append(p);};
     summary.dataset.testid='information-scorecard';
     row('Settled seasons',score.first+'–'+score.turn);
     row('Meals served',score.meals+'/'+score.needed+' across '+score.fullyFed+' fully fed seasons');
     row('Roads and Granary funded',score.funded+'/4 seasons');
     row('Domestic deliveries',score.foodShipped+' food and '+score.toolsShipped+' tools shipped; '+score.toolsMade+' tools made');
     row('Civilization',score.towns+' inhabited towns; '+score.treasury+' credits and '+score.knowledge+' Knowledge');
     block.append(summary);
    }
    const ending=s.chronicle.informationEnding;
    if(ending&&ending!=='sandbox')out.textContent='Campaign complete: '+endingNames[ending]+'. Export a backup to preserve this score.';
    if(ending==='sandbox')out.textContent='Sandbox continued. This is a live score, not the recorded campaign ending.';
    const visit=(label,id,command)=>{
     const save=button(label,id);save.disabled=!isSaved(s);block.append(save);
     save.addEventListener('click',async()=>{
      if(save.disabled||!fresh(s,block))return;
      save.disabled=true;
      try{
       const r=await commit(command);
       if(!r?.ok&&fresh(s,block))out.textContent=r?.reason==='save'?'The campaign change was not saved.':r?.reason;
      }catch{if(fresh(s,block))out.textContent='The campaign change was not saved.';}
      finally{if(fresh(s,block))save.disabled=false;}
     });
    };
    const turn=era(s).world.turn;
    if(ending&&ending!=='sandbox')visit('Continue as sandbox','information-sandbox',{type:'continue-information-sandbox',turn});
    for(const path of s.chronicle.informationEndings??[])
     visit('Finish: '+endingNames[path],'information-finish-'+path,{type:'finish-information-campaign',path,turn});
    if(!ending&&!(s.chronicle.informationEndings??[]).length)
     block.append(make('p','To finish, feed every town for four Information seasons, fund Roads in at least two, and sustain manufacturing or a solvent food network.'));
    if((!ending||ending==='sandbox')&&previewInformation&&era(s).world.realms[0].state.civic.priorities.includes('granary')){

     const budget=house('Granary budget forecast'),forecast=button('Compare four seasons','information-budget-preview');
     const apply=button('Pause Granary funding','information-budget-apply'),result=status();
     let quoted=null;
     forecast.disabled=!isSaved(s);apply.disabled=true;
     result.textContent='Compare keeping Granary funding with pausing it. Nothing changes until you choose.';
     budget.append(forecast,apply,result);block.append(budget);
     forecast.addEventListener('click',async()=>{
      if(forecast.disabled||!fresh(s,block))return;
      forecast.disabled=true;apply.disabled=true;quoted=null;
      try{
       const q=await previewInformation(s);
       if(!fresh(s,block))return;
       if(!q?.ok||q.season!==era(s).world.turn||q.closes?.length!==4){
        result.textContent=q?.reason??'Forecast unavailable. No budget changed.';return;
       }
       const expected=era(s).world.realms[0].state.civic.priorities.filter(x=>x!=='granary');
       if(JSON.stringify(q.priorities)!==JSON.stringify(expected)){result.textContent='Forecast does not match the current budget.';return;}
       const last=q.closes[3],sum=(side,key)=>q.closes.reduce((x,c)=>x+c[side][key],0);
       const changes=['meals','needed','stock','freight','spoil','deaths','health','stability','relations'].some(key=>q.closes.some(c=>JSON.stringify(c.keep[key])!==JSON.stringify(c.pause[key])));
       result.textContent='Keep / pause over four seasons: '+sum('keep','meals')+'/'+sum('keep','needed')+' vs '+sum('pause','meals')+'/'+sum('pause','needed')+
        ' meals; treasury '+last.keep.treasury+' vs '+last.pause.treasury+' credits; stability '+last.keep.stability+' vs '+last.pause.stability+
        '; food on hand '+last.keep.stock+' vs '+last.pause.stock+'. '+(changes?'Some outcomes differ.':'Other tracked outcomes match in this forecast.');
       quoted=expected;apply.disabled=false;
      }catch{if(fresh(s,block))result.textContent='Forecast unavailable. No budget changed.';}
      finally{if(fresh(s,block))forecast.disabled=false;}
     });
     apply.addEventListener('click',async()=>{
      if(apply.disabled||!quoted||!fresh(s,block))return;
      const priorities=quoted;quoted=null;apply.disabled=true;forecast.disabled=true;
      try{
       const r=await commit({type:'set-programs',priorities});
       if(!r?.ok&&fresh(s,block))result.textContent='The budget was not saved. Compare again.';
      }catch{if(fresh(s,block))result.textContent='The budget was not saved. Compare again.';}
      finally{if(fresh(s,block))forecast.disabled=false;}
     });
    }
    return block;
   }
   if(Object.hasOwn(s.chronicle??{},'informationProblem')){
    const panel=house('Information Networks');
    const reason=status();panel.append(reason);
    const problem=s.chronicle.informationProblem;
    const action=button('Research for 12 Knowledge','information-era-research');
    reason.textContent=problem??(isSaved(s)?'Enter the Information era without advancing the season.':'Save the current campaign before researching.');
    action.disabled=Boolean(problem)||!isSaved(s);
    panel.append(action);block.append(panel);
    action.addEventListener('click',async()=>{
     if(action.disabled||!fresh(s,block))return;
     action.disabled=true;
     try{
      const r=await commit({type:'research',tech:'information-networks',turn:era(s).world.turn});
      if(!r.ok&&fresh(s,block))reason.textContent=r.reason==='save'?'Could not save Information Networks. Your research is unchanged.':r.reason;
     }catch{if(fresh(s,block))reason.textContent='Could not save Information Networks. Your research is unchanged.';}
     finally{if(fresh(s,block))action.disabled=false;}
    });
   }
   out.textContent='Industrial era reached. Coordinate casting and freight in a workshop town.';
   const receipts=s.chronicle.industrialOperation;
   if(receipts){
    const note=make('p');note.dataset.testid='industrial-sustained-operation';
    const towns=era(s).world.realms[0].state.base.towns;
    const label=id=>towns.find(t=>t.id===id)?.name??'Town '+id;
    note.textContent=receipts.complete
     ?'Sustained industry: '+label(receipts.source)+' mined ore for '+label(receipts.workshop)+', which shipped tools to '+label(receipts.recipient)+
      ' in seasons '+receipts.cycles.map(c=>c.toolTurn).join(' and ')+'. All eight recent seasons were fully fed.'
     :'Sustained industry: '+receipts.seasons+' of 8 recent seasons fully fed. Mine and ship ore to a workshop, then send newly made tools to a third town in the next season. Repeat the same chain within the eight-season window.';
    block.append(note);
    const chapter=s.chronicle.industrialEnding;
    if(chapter==='finished'||s.chronicle.industrialCanFinish){
     const finished=chapter==='finished';
     const action=button(finished?'Continue as sandbox':'Finish Industrial chapter',finished?'industrial-continue':'industrial-finish');
     action.disabled=!isSaved(s);
     out.textContent=finished?'Industrial chapter complete and saved. Export a backup to keep the result.':
       'The industry goal is met. Finish to save this result, or keep playing.';
     block.append(action);
     action.addEventListener('click',async()=>{
      if(action.disabled||!fresh(s,block))return;
      action.disabled=true;
      try{
       const r=await commit({type:finished?'continue-industrial-sandbox':'finish-industrial-chapter',turn:era(s).world.turn});
       if(!r.ok)out.textContent=r.reason==='save'?'The change was not saved. Your chapter is unchanged.':r.reason;
      }catch{out.textContent='The change was not saved. Your chapter is unchanged.';}
      finally{if(fresh(s,block))action.disabled=false;}
     });
    }else if(chapter==='sandbox')out.textContent='Industrial sandbox. Continue growing this world.';

   }
   return block;
  }
  const name=button('Research for 10 knowledge','industrial-era-research');
  const problem=researchProblem(era(s),s.chronicle.rows)||
   (era(s).progress.knowledge<10?'Industrial Logistics costs 10 knowledge.':null);
  out.textContent=problem??(isSaved(s)?'Unlock casting and freight in one season.':'Save before researching.');
  name.disabled=Boolean(problem)||!isSaved(s);
  block.append(make('p','Supply chain route: mine and ship ore to a workshop, then deliver tools from that workshop to a third healthy town in two later seasons. Keep all four Commonwealth seasons fully fed and fund Roads. Two paid tool-housing builds still qualify.'),name);
  name.addEventListener('click',async()=>{
    if(name.disabled||!fresh(s,block))return;
    name.disabled=true;
    try{
      const r=await commit({type:'research',tech:'industrial-logistics'});
      out.textContent=r.ok?'Industrial era reached.':r.reason;
    }catch{out.textContent='Research was not saved.';}
    finally{if(fresh(s,block))name.disabled=false;}
  });
  return block;
 }
 function workshop(s,town){
  if(!s||!hasTech(s)||s.chronicle?.industrialEnding==='finished')return null;
  const base=era(s).world.realms[0].state.base,site=base.towns.find(t=>t.id===town);
  const routes=base.routes.filter(r=>r.good==='tools'&&r.from===town&&base.routes.some(x=>x.good==='tools'&&x.from===town&&x.id<r.id));
  if(!site||site.focus!=='craft'||!routes.length)return null;
  const block=house('Cast and dispatch tools'),out=status();
  const label=make('label','Priority route ');
  const selection=make('select');selection.setAttribute('aria-label','Priority tools route');
  for(const r of routes){
   const who=base.towns.find(t=>t.id===r.to);
   const opt=make('option',who?.name??'Town '+r.to);opt.value=String(r.id);selection.append(opt);
  }
  selection.value=String(routes[0].id);label.append(selection);
  const check=button('Preview season','industrial-freight-preview'),go=button('Cast, dispatch and advance','industrial-freight-commit');
  go.disabled=true;check.disabled=!isSaved(s);
  out.textContent=isSaved(s)?'Preview the meal and shipment outcomes before advancing.':'Save before previewing.';
  block.append(label,check,go,out);
  let checked=null,request=0,applying=false;
  const invalidate=()=>{request++;checked=null;go.disabled=true;};
  selection.addEventListener('change',()=>{invalidate();if(!applying)check.disabled=!fresh(s,block);out.textContent='Preview the selected route.';});
  const command=()=>({type:'advance-industrial-freight',town,route:Number(selection.value),turn:base.turn});
  check.addEventListener('click',async()=>{
   if(check.disabled||applying||!fresh(s,block))return;
   invalidate();
   const stamp=request,chosen=command();check.disabled=true;out.textContent='Checking the season…';
   try{
    const quote=await preview(chosen,s);
    if(request!==stamp||!fresh(s,block)||chosen.route!==command().route)return;
    if(!quote.ok){out.textContent=quote.reason;return;}
    checked=chosen;go.disabled=false;
    out.textContent='Next season: '+quote.produced+' tools made, '+quote.delivered+' delivered, '+quote.meals+' meals served.';
   }catch{if(request===stamp)out.textContent='Could not preview this season.';}
   finally{if(request===stamp&&fresh(s,block))check.disabled=false;}
  });
  go.addEventListener('click',async()=>{
   if(go.disabled||!checked||!fresh(s,block)||checked.route!==command().route)return;
   const accepted=checked;invalidate();applying=true;check.disabled=true;selection.disabled=true;
   try{
    const r=await commit(accepted);
    out.textContent=r.ok?'Season advanced and saved.':r.reason;
   }catch{out.textContent='The season was not saved.';}
   finally{applying=false;selection.disabled=false;if(fresh(s,block))check.disabled=false;}
  });
  return block;
 }
 return Object.freeze({research,workshop});
}
