// Scoped relative to the actual build, including GitHub Pages subpaths.
const badge=document.getElementById('offline-status');
if(badge){
 if(!('serviceWorker' in navigator)||!isSecureContext){
  badge.textContent='Offline setup needs a secure connection.';
 }else{
  const update=()=>{
   badge.textContent=navigator.serviceWorker.controller?'Ready to play offline.':'Preparing offline files…';
  };
  navigator.serviceWorker.addEventListener('controllerchange',update);
  update();
  navigator.serviceWorker.register(new URL('./sw.js',import.meta.url),{updateViaCache:'none'}).then(registration=>{
   function report(){
    if(registration.waiting&&navigator.serviceWorker.controller)
     badge.textContent='Update ready. Close and reopen AEON when convenient.';
    else if(registration.active&&!navigator.serviceWorker.controller)
     badge.textContent='Reopen AEON once to finish offline setup.';
    else update();
   }
   report();
   registration.addEventListener('updatefound',()=>{
    registration.installing?.addEventListener('statechange',report);
   });
   registration.installing?.addEventListener('statechange',report);
  }).catch(()=>{
   badge.textContent=navigator.serviceWorker.controller?'Offline copy still available.':'Offline setup failed; reconnect and reopen.';
  });
 }
}
