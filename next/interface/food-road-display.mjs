// Map annotation from committed cargo, not an estimate of hunger or the next close.
export function isFullFoodRoad(route){
 return route?.good==='food' && Number.isSafeInteger(route.capacity) && route.capacity>0 &&
  route.lastShipped===route.capacity;
}

export function foodRoadSummary(realm,town){
 const base=realm?.state?.base;
 if(!base||!base.towns.some(t=>t.id===town&&t.adults+t.youth+t.elders>0))return '';
 return base.routes.filter(r=>r.to===town&&isFullFoodRoad(r)).map(r=>{
  const origin=base.towns.find(t=>t.id===r.from);
  return origin?`Food road from ${origin.name} ran at capacity: ${r.lastShipped}/${r.capacity} food last season.`:'';
 }).filter(Boolean).join(' ');
}

// A pair of crossbars behind the existing direction arrow, visible at town-detail zoom only.
export function paintFullFoodRoad(ctx,route,tilePx,size){
 if(tilePx<24||!isFullFoodRoad(route))return false;
 ctx.save();
 ctx.lineCap='round';
 const draw=()=>{
  ctx.beginPath();
  for(const x of [-size*1.15,-size*.82]){
   ctx.moveTo(x,-size*.35);ctx.lineTo(x,size*.35);
  }
  ctx.stroke();
 };
 ctx.strokeStyle='#09131c';ctx.lineWidth=3.5;draw();
 ctx.strokeStyle='#f7e5ba';ctx.lineWidth=1.2;draw();
 ctx.restore();
 return true;
}
