/** Route- and town-linked evidence; not an assertion that individual fungible units were tracked. */
export function provenIndustrialChain(rows){
 for(let i=0;i<rows.length-2;i++){
  const earlier=rows[i];
  if(!earlier.roads)continue;
  for(const ore of earlier.oreFreight??[]){
   if(ore.units<2||!earlier.liveExtraction?.some(x=>x.town===ore.from&&x.units>0)||
      !earlier.healthyTowns.includes(ore.from)||!earlier.healthyTowns.includes(ore.to))continue;
   const destinations=new Map();
   for(const row of rows.slice(i+1)){
    if(!row.roads||!row.healthyTowns.includes(ore.to))continue;
    const paid=row.liveCraft?.find(x=>x.town===ore.to&&x.tools>0&&x.ore>0);
    if(!paid)continue;
    for(const freight of row.toolFreight){
     if(freight.from!==ore.to||freight.to===ore.from||freight.to===ore.to||freight.units<1||
        !row.healthyTowns.includes(freight.to))continue;
     const seen=destinations.get(freight.to);
     if(seen&&seen!==row.turn)return Object.freeze({source:ore.from,workshop:ore.to,destination:freight.to,oreSeason:earlier.turn,toolSeasons:[seen,row.turn]});
     destinations.set(freight.to,row.turn);
    }
   }
  }
 }
 return null;
}
