// Read-only progress from committed rows. Does not track individual fungible units.
// All eight seasons must be fully provisioned, and two disjoint cycles must use the
// same three inhabited, healthy towns with actual extraction, manufacture and delivery.
export function industrialOperation(rows,turn){
 const observed=rows.slice(-8);
 const fed=row=>row.industrialActive===true&&row.needed>0&&row.actual===row.needed;
 let seasons=0;
 for(let i=observed.length-1;i>=0;i--){
  if(observed[i].turn!==turn-seasons||!fed(observed[i]))break;
  seasons++;
 }
 const windows=new Map();
 if(seasons===8){
  for(let i=0;i<observed.length-1;i++){
   const mine=observed[i],factory=observed[i+1];
   if(!mine.roads||!factory.roads)continue;
   for(const ore of mine.oreFreight){
    if(!(ore.units>0)||!mine.healthyTowns.includes(ore.from)||!mine.healthyTowns.includes(ore.to)||
      !mine.liveExtraction.some(x=>x.town===ore.from&&x.units>0)||
      !factory.liveCraft.some(x=>x.town===ore.to&&x.ore>0&&x.tools>0))continue;
    for(const delivery of factory.toolFreight){
     if(delivery.from!==ore.to||delivery.to===ore.from||delivery.to===ore.to||!(delivery.units>0)||
       !factory.healthyTowns.includes(delivery.from)||!factory.healthyTowns.includes(delivery.to))continue;
     const key=[ore.from,ore.to,delivery.to].join(':'),first=windows.get(key);
     const current={oreTurn:mine.turn,toolTurn:factory.turn,ore:ore.units,tools:delivery.units};
     if(first&&current.oreTurn>first.toolTurn){
      return Object.freeze({seasons,complete:true,source:ore.from,workshop:ore.to,recipient:delivery.to,
       cycles:Object.freeze([first,Object.freeze(current)])});
     }
     if(!first)windows.set(key,Object.freeze(current));
    }
   }
  }
 }
 return Object.freeze({seasons,complete:false});
}
