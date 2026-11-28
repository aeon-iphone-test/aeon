import {engineV3 as engine, restoreV3 as restore} from './engine/v3.mjs';
import {rulesV3 as gameplayRules} from './gameplay/v3/rules.mjs';
import {mountPoliticsShell as mountShell} from './interface/politics-shell.mjs';
import {openWorldStore} from './world-store.mjs';

const id = name => document.getElementById(name);
const root = id('app'), menu = id('session-menu'), say = text => { id('save-status').textContent=text; };
const seed = 2026;
const scope = new URL('./', location.href).pathname;
let port, shell, db, expected = null, busy = false;

function newPort(){return engine.createPort(engine.create({seed,width:24,height:16}),gameplayRules);}
function show(next){
  shell?.destroy();port=next;
  shell=mountShell(root,port,{mode:'live',showGuide:true});
  root.removeAttribute('aria-busy');
}
function controls(){
  id('save').disabled=busy||!db;
  id('resume').disabled=busy||!db;
  id('restart').disabled=busy;
}
async function operation(fn){
  if(busy)return;busy=true;controls();
  try{await fn();}catch(e){say(e instanceof Error?e.message:'Could not access local save.');}
  finally{busy=false;controls();}
}
id('save').addEventListener('click',()=>operation(async()=>{
  const state=port.getState();
  const text=await engine.encode(state,[]);
  expected=await db.save(expected,text);
  say('Saved on this device · Season '+state.tick+'.');
}));
id('resume').addEventListener('click',()=>operation(async()=>{
  const stored=await db.read();
  if(stored===null){say('No local save to resume.');return;}
  const next=await restore(stored,gameplayRules);
  expected=stored;show(next);
  say('Save resumed · Season '+next.getState().tick+'.');
}));
id('restart').addEventListener('click',()=>{
  if(busy||!confirm('Start a new map? Unsaved progress will be lost. Your saved game stays.'))return;
  show(newPort());menu.open=false;say('New world · Saved game unchanged.');
});
show(newPort());
await operation(async()=>{
  db=await openWorldStore(indexedDB,scope,3);
  expected=await db.read();
  if(expected===null){say('No local save yet.');return;}
  try{const next=await restore(expected,gameplayRules);show(next);say('Save resumed · Season '+next.getState().tick+'.');}
  catch{say('Saved game could not be read. It has not been changed.');db.close();db=null;}
});
