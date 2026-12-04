import {provenIndustrialChain} from '../gameplay/industrial-chain-proof.mjs';

const roles=Object.freeze({
 source:Object.freeze({name:'Ore source',color:'#d0c9ef'}),
 workshop:Object.freeze({name:'Tool workshop',color:'#ffd282'}),
 destination:Object.freeze({name:'Tool recipient',color:'#b6e7d0'})
});
export function chainRoles(snapshot){
 const rows=snapshot?.chronicle?.rows?.slice(-4);
 const turn=snapshot?.world?.era?.world?.turn;
 if(!rows||rows.length!==4||!rows.every((x,i)=>x.turn===turn-3+i&&x.commonwealth&&x.needed>0&&x.actual===x.needed))return null;
 const proof=provenIndustrialChain(rows);
 if(!proof)return null;
 return Object.freeze(Object.fromEntries(Object.keys(roles).map(key=>[proof[key],Object.freeze({
  role:key,...roles[key], detail:key==='source'
   ?'Ore source · delivered ore in season '+proof.oreSeason+'.'
   :roles[key].name+' · confirmed tool shipments in seasons '+proof.toolSeasons.join(' and ')+'.'
 })])));
}
export function createChainRoleLookup(read){
 let last,current;
 return town=>{
  const now=read();
  if(now!==last){current=chainRoles(now);last=now;}
  return current?.[town];
 };
}
// Large-scale view stays uncluttered. The shapes remain distinct without color.
export function paintChainRole(ctx,role,cx,cy,r,tilePx){
 if(!role||tilePx<24)return false;
 const s=Math.min(6,Math.max(4,tilePx/8)),x=cx-r*.8,y=cy-r*.82;
 ctx.save();ctx.beginPath();
 if(role.role==='source'){
  ctx.moveTo(x,y-s);ctx.lineTo(x+s,y);ctx.lineTo(x,y+s);ctx.lineTo(x-s,y);
 }else if(role.role==='workshop'){
  ctx.rect(x-s*.8,y-s*.8,s*1.6,s*1.6);
 }else{
  ctx.moveTo(x,y-s);ctx.lineTo(x+s,y+s*.8);ctx.lineTo(x-s,y+s*.8);
 }
 ctx.closePath();ctx.fillStyle=role.color;ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle='#10202c';ctx.stroke();ctx.restore();
 return true;
}

// One summary for the selected town, using the same committed domestic
// snapshot as the map. Separate links with goods in motion from built links.
const industryGoods=new Set(['ore','timber','tools']);
export function selectedIndustryFreight(routes,townId){
 const tally={incoming:{shipped:0,built:0},outgoing:{shipped:0,built:0}};
 for(const route of routes){
  if(!industryGoods.has(route?.good)||!Number.isSafeInteger(route.lastShipped)||route.lastShipped<0)continue;
  const side=route.from===townId?tally.outgoing:route.to===townId?tally.incoming:null;
  if(!side)continue;
  side.built++;
  if(route.lastShipped>0)side.shipped++;
 }
 return tally.incoming.built||tally.outgoing.built?tally:null;
}
export function createIndustryFreightLookup(){
 let lastRoutes,lastTown,tally;
 return (routes,townId)=>{
  if(routes!==lastRoutes||townId!==lastTown){tally=selectedIndustryFreight(routes,townId);lastRoutes=routes;lastTown=townId;}
  return tally;
 };
}
export function industryFreightDescription(tally){
 if(!tally)return null;
 const format=side=>side.shipped+' of '+side.built+' roads shipped';
 return 'Last season · Industrial freight · Incoming: '+format(tally.incoming)+' · Outgoing: '+format(tally.outgoing)+'.';
}
export function paintSelectedIndustryFreight(ctx,tally,cx,cy,r,tilePx){
 if(!tally||tilePx<14)return false;
 const y=cy-r-11;
 for(const [side,x] of [[tally.incoming,cx-9],[tally.outgoing,cx+9]]){
  if(!side.built)continue;
  ctx.save();
  // Flow is left to right, into the settlement on the left and out on the right. A filled
  // arrowhead means at least one such road shipped; hollow means all idle.
  ctx.beginPath();ctx.moveTo(x+5,y);ctx.lineTo(x-3,y-4);ctx.lineTo(x-3,y+4);ctx.closePath();
  ctx.lineJoin='round';ctx.strokeStyle='#122330';ctx.lineWidth=3.2;ctx.stroke();
  if(side.shipped){ctx.fillStyle='#fcf1c4';ctx.fill();}
  ctx.strokeStyle='#fcf1c4';ctx.lineWidth=1.25;ctx.stroke();ctx.restore();
 }
 return true;
}
