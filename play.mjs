import {engine, restore} from './engine/index.mjs';
import {gameplayRules} from './gameplay/rules.mjs';
import {mountShell} from './interface/shell.mjs';

const id = name => document.getElementById(name);
const root = id('app'), menu = id('session-menu'), say = text => { id('save-status').textContent=text; };
const seed = 2026;
const scope = new URL('./', location.href).pathname;
const slot = 'world';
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
function openStore(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('aeon-world-v1:'+encodeURIComponent(scope),1);
    req.onupgradeneeded=()=>req.result.createObjectStore('saves');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('Close another open version to use saves.'));
  });
}
function access(write=null){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('saves',write ? 'readwrite':'readonly'), store=tx.objectStore('saves'), q=store.get(slot);
    let result, error;
    q.onsuccess=()=>{
      const raw=q.result??null;
      if(write&&raw!==write.expected){error=new Error('Another tab changed the save. Resume it first.');tx.abort();return;}
      if(write)store.put(write.text,slot);
      result=write?write.text:raw;
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(error??tx.error??new Error('Storage write aborted.'));
    tx.onerror=()=>reject(tx.error);
  });
}
async function operation(fn){
  if(busy)return;busy=true;controls();
  try{await fn();}catch(e){say(e instanceof Error?e.message:'Could not access local save.');}
  finally{busy=false;controls();}
}
id('save').addEventListener('click',()=>operation(async()=>{
  const state=port.getState();
  const text=await engine.encode(state,[]);
  expected=await access({expected,text});
  say('Saved on this device · Season '+state.tick+'.');
}));
id('resume').addEventListener('click',()=>operation(async()=>{
  const stored=await access();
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
  db=await openStore();
  expected=await access();
  if(expected===null){say('No local save yet.');return;}
  try{const next=await restore(expected,gameplayRules);show(next);say('Save resumed · Season '+next.getState().tick+'.');}
  catch{say('Saved game could not be read. It has not been changed.');db.close();db=null;}
});
