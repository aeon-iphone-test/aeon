// A fixed read-only comparison with the same player work orders in both arms.
import {withOreTrace,readOreTrace} from '../gameplay/ore-work-trace.mjs';
const reject=reason=>({ok:false,reason});
const province=p=>p.snapshot().world.era.world.realms[0].state.base;
export function forecastFieldReserveSupply(resume,bytes,town,turn){
 if(typeof bytes!=='string'||bytes.length>16*1024*1024||
   !Number.isSafeInteger(town)||town<1||town>10000||!Number.isSafeInteger(turn)||turn<0)
  return reject('Invalid saved season.');
 const ordinary=resume(bytes),invest=resume(bytes);
 const base=province(ordinary), farm=base.towns.find(t=>t.id===town);
 const road=base.routes.find(x=>x.from===town&&x.good==='food'&&x.load==='food-buffer');
 if(base.turn!==turn||!farm||farm.focus!=='food'||farm.stocks.tools<1||!road)return reject('Choose a saved Food town with a tool and a buffered food route.');
 const beforeStock=base.towns.find(t=>t.id===road.to).stocks.food;
 const seen=[];
 const settle=(port,command)=>withOreTrace(()=>{
  const result=port.submit(command);
  if(!result.ok)return null;
  const w=port.snapshot().world.era.world,s=w.realms[0].state.base;
  return {turn:w.turn,delivered:s.routes.find(x=>x.id===road.id)?.lastShipped??0,
    farmStock:s.towns.find(x=>x.id===town)?.stocks.food??0,
    destinationStock:s.towns.find(x=>x.id===road.to)?.stocks.food??0,
    mealWorld:w.realms.map(r=>[r.id,r.state.base.ledger.deaths,readOreTrace(r.state.base.ledger).map(x=>[x.town,x.mealUnmet])]),
    tools:s.ledger.produced.tools,spent:s.ledger.consumed.tools,timber:s.ledger.produced.timber};
 });
 for(let i=0;i<4;i++){
  if(i===1||i===2){
   for(const q of [ordinary,invest]){
    const r=q.submit({type:'set-focus',town,focus:i===1?'materials':'food'});
    if(!r.ok)return reject('The compared Materials shift is unavailable.');
   }
  }
  const a=settle(ordinary,{type:'advance'}),b=settle(invest,i===0?{type:'advance-tool-harvest',town,turn}:{type:'advance'});
  if(!a||!b)return reject('This investment is not available for the compared seasons.');
  if(a.tools!==b.tools||JSON.stringify(a.mealWorld)!==JSON.stringify(b.mealWorld))
   return reject('This plan changes tool production, meals or deaths.');
  if(i===0&&b.spent-a.spent!==1)return reject('The trade-off could not be verified.');
  seen.push({turn:a.turn,ordinary:a.delivered,invested:b.delivered,farmFood:[a.farmStock,b.farmStock],
    destinationFood:[a.destinationStock,b.destinationStock],timber:[a.timber,b.timber]});
 }
 if(seen[1].timber.some(x=>x<=0)||!seen.some(x=>x.invested>x.ordinary))
  return reject('No verified extra food delivery in four seasons with this work plan.');
 const destination=base.towns.find(t=>t.id===road.to).name;
 return {ok:true,turn,town,spent:1,beforeStock,destination,rows:seen};
}
