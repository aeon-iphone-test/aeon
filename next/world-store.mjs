// AEON V2–V12 and the private food-relay mode (V14, slot food-relay only). Keep the V1 database untouched. Scoped by version and exact launch directory.
export async function openWorldStore(factory, scope, version, slot = 'world'){
  if(![2,3,4,5,6,7,8,9,10,11,12,14].includes(version)||typeof scope!=='string'||!scope.startsWith('/')||!scope.endsWith('/')||
    (version===4?!['riverlands','uplands'].includes(slot):version===14?slot!=='food-relay':slot!=='world'&&!(version===12&&(slot==='trade-challenge'||slot==='priority-world'||slot==='local-market'||slot==='adaptive-market'||slot==='roads-market'||slot==='housing-project-market'||slot==='fiscal-market'||slot==='executable-market'||slot==='workshop-project-market'||slot==='paid-housing-market'||slot==='granary-logistics'||slot==='protected-market'||slot==='guild-shifts'||slot==='workshop-stock'||slot==='rival-stock'||slot==='chronicle'))))
    throw new Error('Invalid save namespace.');
  return openExactSave(factory,'aeon-world-v'+version+':'+encodeURIComponent(scope),slot);
}

// A dedicated database, not a slot in any standard or challenge namespace.
export function openCharterStore(factory,scope){
  if(typeof scope!=='string'||!/^\/(?:[^/?#]+\/)*$/.test(scope)||scope.includes('\\')||
     scope.split('/').some(part=>part==='.'||part==='..'))
    return Promise.reject(new Error('Invalid charter save namespace.'));
  return openExactSave(factory,'aeon-optional-charter-v1:'+encodeURIComponent(scope),'charter');
}

async function openExactSave(factory,name,slot){
  const db = await new Promise((resolve,reject)=>{
    const request=factory.open(name,1);
    let blocked=false;
    request.onupgradeneeded=()=>request.result.createObjectStore('saves');
    request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result);};
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>{blocked=true;reject(new Error('Close another open version to use saves.'));};
  });
  db.onversionchange=()=>db.close();
  function access(write){
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction('saves',write?'readwrite':'readonly');
      const store=transaction.objectStore('saves'), request=store.get(slot);
      let result, failure;
      request.onsuccess=()=>{
        const raw=request.result??null;
        if(write){
          if(raw!==write.expected){
            failure=new Error('Another tab changed the save. Resume it first.');
            transaction.abort();return;
          }
          store.put(write.text,slot);
        }
        result=write?write.text:raw;
      };
      transaction.oncomplete=()=>resolve(result);
      transaction.onabort=()=>reject(failure??transaction.error??new Error('Storage transaction aborted.'));
    });
  }
  return Object.freeze({
    read:()=>access(null),
    save:(expected,text)=>{
      if((expected!==null&&typeof expected!=='string')||typeof text!=='string'||!text)
        return Promise.reject(new Error('Invalid save payload.'));
      return access({expected,text});
    },
    close:()=>db.close()
  });
}
