// Report only settled decisions. The report does not mutate saves, award
// achievements, or imply that the wider campaign is complete.
export function informationScore(snapshot){
 const era=snapshot?.world?.era, rows=snapshot?.chronicle?.rows;
 if(era?.progress.era!=='information'||!Array.isArray(rows)||rows.length!==4||
    !rows.every((row,i)=>row.turn===era.world.turn-3+i))return null;
 const sum=values=>values.reduce((a,b)=>a+b,0);
 const own=era.world.realms[0],civic=own.state.civic, towns=own.state.base.towns;
 const row={
  turn:era.world.turn,first:rows[0].turn,
  meals:sum(rows.map(x=>x.actual)),needed:sum(rows.map(x=>x.needed)),
  fullyFed:rows.filter(x=>x.needed>0&&x.needed===x.actual).length,
  funded:rows.filter(x=>x.roads&&x.granary).length,
  foodShipped:sum(rows.map(x=>x.foodHaul)),
  toolsMade:sum(rows.map(x=>x.toolsMade)),
  toolsShipped:sum(rows.flatMap(x=>x.toolFreight.map(f=>f.units))),
  towns:towns.filter(x=>x.adults+x.youth+x.elders>0).length,
  treasury:civic.treasury,
  knowledge:era.progress.knowledge
 };
 if(Object.values(row).some(x=>!Number.isSafeInteger(x)||x<0)||row.meals>row.needed)return null;
 return Object.freeze(row);
}

export const endingNames=Object.freeze({manufacturing:'Manufacturing network',resilience:'Regional resilience'});
export function informationEndings(snapshot){
 const score=informationScore(snapshot),rows=snapshot?.chronicle?.rows;
 if(!score||score.fullyFed!==4||score.towns<3||!rows.every(r=>r.informationActive))return [];
 const active=rows.filter(r=>r.roads).length;
 if(active<2)return [];
 const ret=[];
 if(rows.filter(r=>r.roads&&r.liveCraft.some(m=>m.tools>0&&m.ore>0&&r.toolFreight.some(x=>x.from===m.town&&x.units>0))).length>=2)
  ret.push('manufacturing');
 if(score.foodShipped>0&&score.treasury>=8)ret.push('resilience'); // Four ordinary paid Roads closes at 2 each.
 return ret;
}
