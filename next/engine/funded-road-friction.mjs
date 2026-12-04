// Draft seam for market routes: only overlap with real, flowing, funded roads can reduce friction.
// This module neither creates a lane nor changes route capacity, stocks, precedence or eligibility.
                                                      
                                                                 

                                                    
const edge=(a       ,b       )=>a<b?a+':'+b:b+':'+a;

export function fundedRoadFriction(world            ,from         ,to         ,route          ){
  const clip=Object.freeze({baseCost:route.cost,effectiveCost:route.cost,sharedFundedRoadEdges:0});
  if(!Number.isSafeInteger(route.cost)||route.cost<=1||route.capacity<=0||route.path.length<2)return clip;
  const marketEdges=new Set        ();
  for(let i=1;i<route.path.length;i++)marketEdges.add(edge(route.path[i-1] ,route.path[i] ));
  const shared=new Set        ();
  for(const endpoint of [from,to]){
    const state=world.realms.find(r=>r.id===endpoint.realm)?.state;
    if(!state?.civic.report.funded.includes('roads'))continue;
    const town=state.base.towns.find(t=>t.id===endpoint.town);
    if(!town||town.youth+town.adults+town.elders===0)continue;
    for(const domestic of state.base.routes){
      if(domestic.lastShipped<=0||(domestic.to!==endpoint.town&&domestic.from!==endpoint.town))continue;
      for(let i=1;i<domestic.path.length;i++){
        const k=edge(domestic.path[i-1] ,domestic.path[i] );
        if(marketEdges.has(k))shared.add(k);
      }
    }
  }
  const effectiveCost=route.cost-Math.min(shared.size,route.cost-1);
  return Object.freeze({baseCost:route.cost,effectiveCost,sharedFundedRoadEdges:shared.size});
}
