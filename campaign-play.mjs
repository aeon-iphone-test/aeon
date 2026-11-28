import {engineV4 as engine,restoreV4 as restore} from './engine/v4.mjs';
import {rulesV4 as rules} from './gameplay/v4/rules.mjs';
import {campaignBlockers,foodOutlook,routeStatus} from './gameplay/v4/advisor.mjs';
import {mountCampaignShell} from './interface/campaign-shell.mjs';
import {openWorldStore} from './world-store.mjs';
import {downloadBackup,importBackup} from './backup.mjs';

const id=name=>document.getElementById(name), root=id('app'), menu=id('session-menu'), picker=id('scenario');
const say=text=>{id('save-status').textContent=text;};
const scope=new URL('./',location.href).pathname;
const path=new URL(location.href);
const scenario=path.searchParams.get('world')==='uplands'?'uplands':'riverlands';
picker.value=scenario;
let port,shell,db,expected=null,busy=false,cleanRevision=0,corrupt=false;

// Rules publish immutable snapshots. Query at most once per snapshot, never per pan frame.
function memoizeAdvice(query){
 const byState=new WeakMap();
 return state=>{
  if(!byState.has(state))byState.set(state,query(state));
  return byState.get(state);
 };
}
const advisor=Object.freeze({
 campaignBlockers:memoizeAdvice(campaignBlockers),
 foodOutlook:memoizeAdvice(foodOutlook),
 routeStatus:memoizeAdvice(routeStatus),
});
function newPort(){return engine.createPort(engine.create(undefined,scenario),rules);}
function show(next){
 shell?.destroy();
 const guarded=Object.freeze({
  getState:next.getState,subscribe:next.subscribe,
  dispatch(command){
   return busy?{ok:false,code:'illegal-action',message:'Wait for the local game operation to finish.'}:next.dispatch(command);
  },
 });
 shell=mountCampaignShell(root,guarded,{mode:'live',showGuide:true,advisor});
 port=next;cleanRevision=port.getState().revision;
}
function controls(){
 id('save').disabled=busy||!db||corrupt;
 id('export-backup').disabled=busy||!port;
 id('import-backup').disabled=busy||!db;
 id('resume').disabled=busy||!db;
 id('restart').disabled=busy;
 picker.disabled=busy;
 root.inert=busy;
 if(busy)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');
}
async function operation(fn){
 if(busy)return;busy=true;controls();
 try{await fn();}catch(e){say(e instanceof Error?e.message:'Could not access local save.');}
 finally{busy=false;controls();}
}
function mayLeave(question){return port.getState().revision===cleanRevision||confirm(question);}
picker.addEventListener('change',()=>{
 if(!mayLeave('Switch worlds? Unsaved progress in this world will be lost; saved games stay.')){picker.value=scenario;return;}
 path.searchParams.set('world',picker.value);
 location.assign(path.href);
});
id('save').addEventListener('click',()=>operation(async()=>{
 const state=port.getState();
 expected=await db.save(expected,await engine.encode(state,[]));
 cleanRevision=state.revision;
 say('Saved on this device · Season '+state.tick+'.');
}));
async function resume(reportEmpty='No local save to resume.'){
 const stored=await db.read();
 if(stored===null){say(reportEmpty);return;}
 const next=await restore(stored,rules);
 if(next.getState().campaign.scenario!==scenario)throw new Error('Save belongs to a different starting world.');
 expected=stored;corrupt=false;show(next);say('Save resumed · Season '+next.getState().tick+'.');
}
id('resume').addEventListener('click',()=>{
 if(mayLeave('Resume this save and discard the current unsaved changes?'))void operation(()=>{say('Opening saved campaign…');return resume();});
});
id('restart').addEventListener('click',()=>{
 if(busy||!confirm('Start a new map? Unsaved progress will be lost. Your saved game stays until you choose to save again.'))return;
 show(newPort());menu.open=false;say('New world · Saved game unchanged.');
});
id('export-backup').addEventListener('click',()=>operation(async()=>{
 downloadBackup(await engine.encode(port.getState(),[]),scenario);
 say('Backup exported.');
}));
const backupInput=id('backup-file');
id('import-backup').addEventListener('click',()=>backupInput.click());
backupInput.addEventListener('change',()=>{
 const file=backupInput.files?.[0];backupInput.value='';
 if(!file)return;
 void operation(async()=>{
  const selection=await importBackup(file,{
   restore:text=>restore(text,rules),scenario,store:db,expected,
   onConfirm:info=>confirm('Restore season '+info.tick+' from this file? This replaces this world’s local save and discards unsaved play.'),
  });
  if(!selection){say('Restore cancelled. Current game unchanged.');return;}
  expected=selection.text;corrupt=false;show(selection.port);
  say('Backup restored · Season '+port.getState().tick+'.');
 });
});
await operation(async()=>{
 db=await openWorldStore(indexedDB,scope,4,scenario);
 try{expected=await db.read();}
 catch(e){db.close();db=null;throw e;}
 if(expected===null){say('No local save yet.');return;}
 try{
  const recovered=await restore(expected,rules);
  if(recovered.getState().campaign.scenario!==scenario)throw new Error('Wrong campaign');
  show(recovered);
  say('Save resumed · Season '+port.getState().tick+'.');
 }catch{
  corrupt=true;
  say('Saved game could not be read. It has not been changed. You can restore a backup.');
 }
});
if(!port)show(newPort());
controls();
