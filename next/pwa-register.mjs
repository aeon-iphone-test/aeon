// A first navigation to the preview may still be served by the parent app's worker.
const badge=document.getElementById('offline-status');
if(badge){
 if(!('serviceWorker' in navigator)||!isSecureContext){
  badge.textContent='Offline setup needs a secure connection.';
 }else{
  const workers=navigator.serviceWorker;
  const expected=new URL('./sw.js',import.meta.url);
  if(!['/aeon/next/','/aeon/next/index.html'].includes(location.pathname)||new URL('./',expected).pathname!=='/aeon/next/')throw Error('Use the isolated Information cache scope.');
  const isOwn=worker=>worker?.scriptURL===expected.href;
  let registration,failed=false;
  let sequence=0;
  const report=()=>{
   const ticket=++sequence,controller=workers.controller;
   if(!isOwn(controller)){
    badge.textContent=failed?'Offline setup failed; reconnect and reopen.'
     :isOwn(registration?.active)?'Reopen AEON Rival Information once to finish offline setup.':'Preparing offline files…';
    return;
   }
   badge.textContent='Checking offline files…';
   const channel=new MessageChannel();
   const finish=ready=>{
    clearTimeout(timeout);
    channel.port1.close();
    if(ticket!==sequence||workers.controller!==controller)return;
    badge.textContent=ready
     ?(isOwn(registration?.waiting)?'Update ready. Close and reopen AEON Rival Information when convenient.':'Ready to play offline.')
     :'Offline files not verified. Reconnect and reopen AEON Rival Information.';
   };
   const timeout=setTimeout(()=>finish(false),1500);
   channel.port1.onmessage=event=>finish(event.data===true);
   try{controller.postMessage('aeon-offline-status',[channel.port2]);}catch{finish(false);}
  };
  workers.addEventListener('controllerchange',report);
  window.addEventListener('online',report);
  window.addEventListener('offline',report);
  window.addEventListener('pageshow',report);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)report();});
  report();
  workers.register(expected,{scope:'/aeon/next/',updateViaCache:'none'}).then(result=>{
   registration=result;
   report();
   registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',report));
   registration.installing?.addEventListener('statechange',report);
  }).catch(()=>{failed=true;report();});
 }
}
