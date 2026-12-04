// One stack-local signed physical logistics plan; never reuses a queue entry or serializes mutable data.
let authorized;
export function withSpareFreight(plan,run){
 const earlier=authorized;authorized=plan;
 try{return run();}finally{authorized=earlier;}
}
export function mineForSpareFreight(opening,town,workers,crop,ore,ceiling,foodPerWorker){
 const p=authorized;
 if(!p?.mine||opening.turn+1!==p.season||opening.world.seed!==p.seed||town.id!==p.from)return 0;
 if(workers-Math.ceil(crop/foodPerWorker)<p.mine||ore<p.mine||town.stocks.ore+p.mine>ceiling)return 0;
 p.mined=p.mine;
 return p.mine;
}
export function postSpareFreight(opening,towns,routes){
 const p=authorized;
 if(!p||opening.turn+1!==p.season||opening.world.seed!==p.seed)return;
 const road=routes.find(r=>r.id===p.road&&r.from===p.from&&r.to===p.to&&r.good==='food'),from=towns.find(t=>t.id===p.from),to=towns.find(t=>t.id===p.to);
 if(!road||road.capacity-road.lastShipped<p.units||!from||!to||from.stocks.ore<p.units+1||to.stocks.ore!==0||p.mine&&p.mined!==p.mine)return;
 from.stocks.ore-=p.units;to.stocks.ore+=p.units;
 p.posted=true;
}
