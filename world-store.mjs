// AEON V2–V4. Keep the V1 database untouched. Scoped by version and exact launch directory.
export async function openWorldStore(factory, scope, version, slot = 'world'){
  if(![2,3,4].includes(version)||typeof scope!=='string'||!scope.startsWith('/')||!scope.endsWith('/')||
    (version===4?!['riverlands','uplands'].includes(slot):slot!=='world'))
    throw new Error('Invalid save namespace.');
  const db = await new Promise((resolve,reject)=>{
    const request=factory.open('aeon-world-v'+version+':'+encodeURIComponent(scope),1);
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
