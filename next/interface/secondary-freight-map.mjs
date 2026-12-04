// Drawing/read model for the latest committed physical ore receipt. No budget, ticks, or UI animation.
export function createSecondaryFreightLookup(game,isCommitted){
 let seen,byRoad,byDestination;
 const key=(realm,local)=>realm+':'+local;
 function refresh(turn){
  const snapshot=game.snapshot(),w=snapshot?.world?.era?.world;
  if(!w||w.turn!==turn||!isCommitted(snapshot))return false;
  if(snapshot===seen)return true;
  byRoad=new Map();byDestination=new Map();
  for(const rival of snapshot.world.rivals){
   if(rival.id!==2&&rival.id!==3)continue;
   const close=rival.industryCloses?.at(-1);
   const base=w.realms.find(r=>r.id===rival.id)?.state?.base;
   if(!base||close?.turn!==turn||close.realm!==rival.id||close.seed!==w.seed||!close.roads)continue;
   for(const road of base.routes){
    if(road.good!=='food')continue;
    const receipts=close.oreFreight.filter(x=>x.from===road.from&&x.to===road.to);
    if(receipts.length!==1)continue;
    const ore=receipts[0].units;
    if(!Number.isSafeInteger(ore)||ore<=0||ore+road.lastShipped>road.capacity)continue;
    const origin=base.towns.find(t=>t.id===road.from),target=base.towns.find(t=>t.id===road.to);
    if(!origin||!target)continue;
    const receipt=Object.freeze({ore,origin:origin.name,path:road.path,turn});
    byRoad.set(key(rival.id,road.id),receipt);
    const k=key(rival.id,target.id);byDestination.set(k,[...(byDestination.get(k)??[]),receipt]);
   }
  }
  seen=snapshot;return true;
 }
 return Object.freeze({
  road:(realm,id,turn)=>refresh(turn)?byRoad.get(key(realm,id)):undefined,
  label:(realm,id,turn)=>{
   if(!refresh(turn))return '';
   const items=byDestination.get(key(realm,id))??[];
   return items.map(r=>'S'+r.turn+': '+r.ore+' ore arrived from '+r.origin+' using spare food-road capacity.').join(' ');
  }
 });
}

export function paintSecondaryCargo(ctx,x,y,tilePx,width,height,receipt){
 if(!receipt||tilePx<24||x<-6||y<-6||x>width+6||y>height+6)return false;
 const bump=tilePx*.22;
 y+=bump;
 ctx.save();ctx.fillStyle='#103044';ctx.strokeStyle='#bde2ee';ctx.lineWidth=1.4;
 ctx.beginPath();ctx.moveTo(x,y-4.5);ctx.lineTo(x+4.5,y);ctx.lineTo(x,y+4.5);ctx.lineTo(x-4.5,y);
 ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
 return true;
}
