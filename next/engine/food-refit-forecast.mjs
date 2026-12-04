/** Price and compare exactly one normal Chronicle close without committing anything to the live game. */
export function forecastFoodCorridorRefit(bytes, routeId, turn, resume) {
  if (typeof bytes !== 'string' || !Number.isSafeInteger(routeId) || routeId < 1 ||
      !Number.isSafeInteger(turn) || turn < 0 || typeof resume !== 'function')
    throw new TypeError('Choose a road in this season.');
  const control = resume(bytes), trial = resume(bytes);
  const own = port => port.snapshot().world.era.world.realms[0].state.base;
  const initial = own(control);
  const route = initial.routes.find(r => r.id === routeId);
  const unavailable = reason => Object.freeze({available:false,reason});
  if(initial.turn !== turn) return unavailable('The road preview is for another season.');
  if(!route || route.good !== 'tools' || route.load !== 'tools-buffer' || route.lastShipped !== 0)
    return unavailable('Choose an idle tools-buffer road.');
  const result = trial.submit({type:'refit-distribution-road',route:routeId,turn});
  if(!result.ok) return unavailable(result.reason);
  const built = own(trial).routes.find(r => r.id === routeId);
  const find = (base,id) => base.towns.find(t => t.id === id);
  const source = find(initial,route.from), dest = find(initial,route.to), spent = find(own(trial),route.from);
  if(!source || !dest || !spent || !built || built.good !== 'food' || built.load !== 'food-buffer' ||
     built.from !== route.from || built.to !== route.to || built.capacity !== route.capacity ||
     built.cost !== route.cost || built.path.length !== route.path.length ||
     built.path.some((tile,i)=>tile!==route.path[i]))
    throw new Error('The planned refit does not match the selected road.');
  const cost=Object.freeze({tools:source.stocks.tools-spent.stocks.tools,timber:source.stocks.timber-spent.stocks.timber});
  if(cost.tools!==2 || cost.timber!==2)throw new Error('The food refit did not match its quoted cost.');
  const observe = (port, good) => {
    const close = port.submit({type:'advance'});
    if(!close.ok)throw new Error('The road forecast could not finish: '+close.reason);
    const base=own(port), road=base.routes.find(r => r.id===routeId && r.from===route.from && r.to===route.to && r.good===good);
    const a=find(base,route.from), b=find(base,route.to), row=port.snapshot().chronicle.rows.at(-1);
    if(!road || !a || !b || !row || base.turn!==turn+1 || row.turn!==base.turn)
      throw new Error('The road forecast did not match the next close.');
    return Object.freeze({turn:base.turn,roadShipment:road.lastShipped,served:row.actual,needed:row.needed,
      sourceFood:a.stocks.food,destinationFood:b.stocks.food,sourceHealth:a.health,destinationHealth:b.health});
  };
  const keeping=observe(control,'tools'), refitting=observe(trial,'food');
  return Object.freeze({available:true,routeId,turn,source:source.name,destination:dest.name,cost,keeping,refitting});
}
