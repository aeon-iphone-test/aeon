/** Bounded planning of actual early food movement along existing domestic routes. */
                                                                                          
                                                                                      
                                                                                     

export function protectedFoodDispatch(towns                        ,routes                         )                        {
  const surplus=new Map(towns.map(t=>[t.id,Math.max(0,t.food-t.meal-t.nextReserve)]));
  const deficit=new Map(towns.map(t=>[t.id,Math.max(0,t.meal-t.food)]));
  const out               =[];
  for(const route of [...routes].sort((a,b)=>a.id-b.id)){
    const canSend=surplus.get(route.from)??0;
    const needs=deficit.get(route.to)??0;
    const units=Math.min(canSend,needs,route.capacity);
    if(units<=0)continue;
    surplus.set(route.from,canSend-units);
    deficit.set(route.to,needs-units);
    out.push(Object.freeze({route:route.id,from:route.from,to:route.to,units}));
  }
  return Object.freeze(out);
}
