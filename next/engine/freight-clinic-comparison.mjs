// Exact Freight profile look-ahead. No store, player actions, clock or engine mutation.
export function createFreightClinicComparison(resume){
 const maxBytes=16*1024*1024;
 const encoder=new TextEncoder();
 const population=t=>t.youth+t.adults+t.elders;
 return function compare(anchor){
  if(typeof anchor!=='string'||anchor.length<1||anchor.length>maxBytes||encoder.encode(anchor).byteLength>maxBytes)
   throw Error('Invalid Freight forecast checkpoint.');
  const first=resume(anchor),opening=first.snapshot();
  if(first.checkpoint()!==anchor||opening.world.era.progress.objective!=='achieved')
   throw Error('Use a canonical Commonwealth campaign checkpoint.');
  const home=s=>s.world.era.world.realms[0].state;
  const base=home(opening).civic.priorities.filter(x=>x!=='clinic');
  const selected=home(opening).civic.priorities.includes('clinic');
  const tracked=opening.world.era.world.realms[0].state.base.towns
   .filter(t=>population(t)>0).sort((a,b)=>a.health-b.health||a.id-b.id).slice(0,3)
   .map(t=>({id:t.id,name:t.name,health:t.health,population:population(t)}));
  if(!tracked.length)throw Error('No inhabited towns to compare.');
  return [false,true].map(clinic=>{
   const p=clinic?resume(anchor):first;
   const priorities=clinic?(selected?home(opening).civic.priorities:[...base,'clinic']):base;
   if(home(p.snapshot()).civic.priorities.join()!==priorities.join()){
    if(!p.submit({type:'set-programs',priorities}).ok)throw Error('Clinic option refused.');
   }
   let imports=0,exports=0,spent=0,funded=0,missed=0;
   for(let i=0;i<4;i++){
    if(!p.submit({type:'advance'}).ok)throw Error('Forecast close refused.');
    const result=p.snapshot(),last=result.chronicle.rows.at(-1),h=home(result),a=result.audit.accounts[0];
    spent+=a.spent;funded+=Number(h.civic.report.funded.includes('clinic'));missed+=last.needed-last.actual;
    imports+=a.settlements.reduce((n,x)=>n+Math.max(0,-x.delta),0);
    exports+=a.settlements.reduce((n,x)=>n+Math.max(0,x.delta),0);
   }
   const result=p.snapshot(),h=home(result),a=result.audit.accounts[0];
   return {clinic,current:clinic===selected,
    turn:opening.world.era.world.turn+1,end:h.base.turn,funded,spent,imports,exports,missed,credits:a.closing,stability:h.civic.stability,
    towns:tracked.map(from=>{const t=h.base.towns.find(x=>x.id===from.id),people=t?population(t):0;
     return {...from,endHealth:people?t.health:null,endPopulation:people};})};
  });
 };
}
