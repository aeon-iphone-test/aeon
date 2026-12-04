                                                                     
import {workersOf} from '../gameplay/depth.mjs';
import {integer, requireValid} from './validation.mjs';

                                                                                
                                                              
                   
                                                                   
     
                                   
                        
                                                                                                                
                                    
                                                            
                                                            
         
     
                       
                                                                          
 

function eligible(source                        ,routeId       ){
  const initial = source.snapshot();
  const {era} = initial.world;
  const player = era.world.realms.find(row => row.id === 1);
  requireValid(integer(routeId, 1) && player && initial.chronicle.industrial &&
    era.progress.technologies.includes('commons') && player.state.civic.report.funded.includes('roads') &&
    initial.chronicle.rows.length <= 4 && initial.chronicle.rows.some(row => row.oreHaul > 0) &&
    initial.chronicle.rows.some(row => row.toolsMade > 0), 'Requires earned industry and currently funded Roads.');
  const before = player.state.base;
  const route = before.routes.find(row => row.id === routeId);
  requireValid(route?.good === 'ore' && route.capacity > 0 && integer(route.cost, 1, 40), 'Choose an existing domestic ore route.');
  const origin = before.towns.find(town => town.id === route.from);
  const workshop = before.towns.find(town => town.id === route.to);
  requireValid(origin && workshop && origin.stocks.timber >= route.cost &&
    workshop.stocks.timber < Math.min(Math.floor(workersOf(workshop) / 2), workshop.stocks.ore),
    'A staffed workshop must have ore and a timber shortfall, and the source must fund the replacement.');

  return {before,route,origin,workshop}         ;
}

/** Read only. UI can advertise actual legal terms without creating disposable drafts. */
export function workshopHaulTerms(source                        ,routeId       ){
  try{
    const {route,origin,workshop}=eligible(source,routeId);
    return Object.freeze({routeId:route.id,from:origin.name,to:workshop.name,timberSpent:route.cost,capacity:route.capacity});
  }catch{return null;}
}

/** Explicitly trade one earned domestic ore corridor for timber. Publish only the completed checkpoint fork. */
export function retaskWorkshopHaul                                      (source      , routeId        ,
    resume                         ) {
  const {before,route,origin} = eligible(source,routeId);
  const checkpoint = source.checkpoint();
  const draft = resume(checkpoint);
  requireValid(draft !== source && draft.checkpoint() === checkpoint, 'Expected an independent exact checkpoint fork.');
  const commands                          = Object.freeze([
    Object.freeze({type: 'close-route'         , route: route.id}),
    Object.freeze({type: 'open-route'         , from: route.from, to: route.to, good: 'timber'         }),
  ]);
  for (const command of commands) {
    const response = draft.submit(command);
    requireValid(response.ok, response.ok ? '' : response.reason);
  }
  const after = draft.snapshot().world.era.world.realms.find(row => row.id === 1) .state.base;
  const replacement = after.routes.find(row => row.from === route.from && row.to === route.to);
  requireValid(replacement?.good === 'timber' && replacement.capacity === route.capacity &&
    replacement.cost === route.cost && replacement.lastShipped === 0 &&
    JSON.stringify(replacement.path) === JSON.stringify(route.path) && after.turn === before.turn &&
    after.towns.length === before.towns.length && !after.routes.some(row => row.id === route.id) &&
    JSON.stringify(after.routes.filter(row => row.id !== replacement.id)) ===
      JSON.stringify(before.routes.filter(row => row.id !== route.id)), 'Replacement must preserve the physical corridor and unrelated routes.');
  for (const town of before.towns) {
    const expected = town === origin ? {...town.stocks, timber: town.stocks.timber - route.cost} : town.stocks;
    requireValid(JSON.stringify(after.towns.find(row => row.id === town.id)?.stocks) === JSON.stringify(expected),
      'Retask stock changes must equal the actual route opening cost.');
  }
  requireValid(source.checkpoint() === checkpoint, 'Source changed during the route transaction.');
  return Object.freeze({port: draft, commands, previousRouteId: route.id, routeId: replacement.id,
    timberSpent: route.cost, capacity: replacement.capacity});
}
