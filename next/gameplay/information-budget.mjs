// Two disposable runs from the same save. This records consequences, not an
// automatic recommendation, and cannot itself spend resources or set policy.
export function compareInformationBudget(resume,anchor,season){
 const refuse=reason=>Object.freeze({ok:false,reason});
 if(typeof anchor!=='string'||anchor.length>16*1024*1024||!Number.isSafeInteger(season)||season<0)
  return refuse('Choose a current saved Information campaign.');
 const keep=resume(anchor),pause=resume(anchor);
 const opening=keep.snapshot(),era=opening.world.era;
 if(keep.checkpoint()!==anchor||pause.checkpoint()!==anchor||era.progress.era!=='information'||era.world.turn!==season)
  return refuse('The comparison needs the current saved Information season.');
 const original=era.world.realms[0].state.civic.priorities;
 if(!original.includes('granary'))return refuse('Granary is not in the current budget.');
 const priorities=original.filter(x=>x!=='granary');
 const change=pause.submit({type:'set-programs',priorities});
 if(!change.ok)return refuse(change.reason);
 const checked=port=>{
  const r=port.submit({type:'advance'});if(!r.ok)return r;
  const s=port.snapshot(),realm=s.world.era.world.realms[0],base=realm.state.base,c=realm.state.civic,w=s.world.era.world;
  const row=s.chronicle.rows.at(-1);
  return {ok:true,turn:base.turn,meals:base.ledger.consumed.food,needed:row.needed,
   stock:base.towns.reduce((a,t)=>a+t.stocks.food,0),freight:row.foodHaul,spoil:base.ledger.spoiled.food,
   deaths:base.ledger.deaths,health:Math.min(...base.towns.map(t=>t.health)),stability:c.stability,
   spent:c.report.spent,treasury:c.treasury,funded:c.report.funded,
   relations:w.relations.filter(r=>r.a===1||r.b===1).map(r=>[r.a,r.b,r.stance,r.trust,r.until])};
 };
 const closes=[];
 for(let i=0;i<4;i++){
  const a=checked(keep),b=checked(pause);
  if(!a.ok||!b.ok)return refuse('The comparison could not close both scenarios.');
  closes.push({turn:a.turn,keep:a,pause:b});
 }
 return {ok:true,season,priorities,closes};
}
