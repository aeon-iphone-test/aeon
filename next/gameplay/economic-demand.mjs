// gameplay/economic-demand.mts: declared food demand and industrial need, derived from what can actually execute. Pure: plain
// integers and strings in, a frozen declaration out. No engine import, no mutation, no randomness, no clock. It changes no
// production, no price, no market score, and grants nothing: a declared need is only what the town can execute and what it is
// missing. Wiring into the engine belongs to DOT.
//
// The model follows the engine's own rules as they are recorded in the reference (gameplay/depth.mts):
//   workforce        = adults + floor(youth / 2)               (elders do not work)
//   food demand      = people + ceil(people / 4) in winter      (demandOf)
//   food production  = focus food ? min(workforce x 2, land food potential) : 0
//   craft run        = one ore and one timber for one tool; runs are at most floor(workforce / 2)
//   craft production = focus craft ? min(runs, ore, timber) : 0
//   housing          = a town over its housing is crowded; one housing block costs timber and adds housing up to a maximum
// A declared need is the gap between what a town holds plus what it can produce now, and what it needs. A need the town cannot
// execute is reported as a blocker with its reason, never as an executable demand.
import {demandOf, workersOf, HOUSING_COST_TIMBER, HOUSING_MAX,guardedMaterialHarvest} from './depth.mjs';

export const ECON_BOUND = 10_000;
export const CRAFT_FOCUS = 'craft';
export const FOCUSES = ['food', 'materials', 'craft', 'mine', 'reserve-work']         ;
                                           
                                   

// Reasons are a fixed vocabulary: a blocker always names one of these.
                     
                                                                                
                                                                  
                                                                             
                                                                           
                                                                    
                                                                       
                                                                                            
                                                                                
                                                                        
                            // a researched program is not funded

                               
                         
                        
                         
                          
                          
                           
                        
                                                                                                                  
                                                                                              
 

                                
                          
                                                                                                                
                                                                                                        
                                                                                                                     
 

                                  
                                                                                              
                                                          
                                                                                           
                                                                                                
                                   
 

                                      
                                                                                  
                                                                                       
                                                                                                              
                                                                                                                 
                                   
 

                                     
                          
                           
                                                                                    
                                   
 

                                     
                                                                
                                                                                  
                                                                         
                                                          
                                   
 

                                  
                         
                        
                                 
                                         
                                       
                                                                     
                                                                                               
 

                                   
                         
                                             
                                                   
                                                                          
                           
                              
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

function validTown(t              )          {
  return isInt(t.realm, 0, 99) && isInt(t.town, 0, ECON_BOUND) && isInt(t.youth, 0, ECON_BOUND) && isInt(t.adults, 0, ECON_BOUND) &&
    isInt(t.elders, 0, ECON_BOUND) && isInt(t.housing, 0, ECON_BOUND) && (FOCUSES                     ).includes(t.focus) &&
    isInt(t.stocks.food, 0, ECON_BOUND) && isInt(t.stocks.timber, 0, ECON_BOUND) && isInt(t.stocks.ore, 0, ECON_BOUND) &&
    isInt(t.stocks.tools, 0, ECON_BOUND) && isInt(t.potentials.food, 0, ECON_BOUND) && isInt(t.potentials.timber, 0, ECON_BOUND) &&
    isInt(t.potentials.ore, 0, ECON_BOUND);
}

// The food this town needs and can produce. Production is only executable under the food focus, and only as far as the land allows.
export function foodOf(t              , season        )                  {
  const people = t.youth + t.adults + t.elders;
  const demand = demandOf(people, season);
  const workforce = workersOf(t);
  let blocker                 = null;
  let producible = 0;
  if (people === 0 || workforce === 0) blocker = 'no-workforce';
  else if (t.focus !== 'food' && !(t.focus==='reserve-work'&&!guardedMaterialHarvest(t,t.potentials,season,((season+1)%4)          ))) blocker = t.potentials.food > 0 ? 'not-on-food-focus' : 'no-land-food';
  else if (t.potentials.food === 0) blocker = 'no-land-food';
  else producible = Math.min(workforce * 2, t.potentials.food);
  const gap = Math.max(0, demand - t.stocks.food - producible);
  return Object.freeze({demand, held: t.stocks.food, producible, gap, blocker: gap > 0 ? blocker : null});
}

// The industrial need of craft, from the real recipe. A town is only declared as needing inputs when it is on the craft focus.
export function industryOf(t              )                      {
  const craftCapacity = t.focus === CRAFT_FOCUS ? Math.floor(workersOf(t) / 2) : 0;
  const runs = Math.min(craftCapacity, t.stocks.ore, t.stocks.timber);
  const oreNeed = t.focus === CRAFT_FOCUS ? Math.max(0, craftCapacity - t.stocks.ore) : 0;
  const timberNeed = t.focus === CRAFT_FOCUS ? Math.max(0, craftCapacity - t.stocks.timber) : 0;
  let blocker                 = null;
  if (t.focus !== CRAFT_FOCUS) blocker = 'not-on-craft-focus';
  else if (craftCapacity === 0) blocker = 'no-workforce';
  else if (oreNeed > 0) blocker = 'needs-ore';
  else if (timberNeed > 0) blocker = 'needs-timber';
  return Object.freeze({craftCapacity, runs, oreNeed, timberNeed, blocker});
}

// The housing this town needs. One block costs timber and adds a fixed step, up to a maximum; the gap is what a block would cover.
export function housingOf(t              )                     {
  const people = t.youth + t.adults + t.elders;
  const gap = Math.max(0, people - t.housing);
  let blocker                 = null;
  if (gap > 0) {
    if (t.housing >= HOUSING_MAX) blocker = 'housing-at-maximum';
    else if (t.stocks.timber < HOUSING_COST_TIMBER) blocker = 'housing-blocked-timber';
  }
  return Object.freeze({people, housing: t.housing, gap, blocker});
}

// The programs a realm can run, from its researched technologies and its funding. A program is never declared as available
// without its technology, and a funded program is reported as funded, not as an effect on food.
export function programsOf(ctx               )                                {
  const known = (tech               ) => tech === null || ctx.technologies.includes(tech);
  const rows                                                        = [
    ['granary', 'granaries'], ['clinic', 'guilds'], ['roads', null], ['high-tax', 'civil-charter'],
  ];
  return Object.freeze(rows.map(([program, requires]) => {
    const available = known(requires);
    const funded = program !== 'high-tax' && ctx.funded.includes(program);
    // A researched program that is not funded is blocked by funding. The high tax band is a setting, not a funded program.
    const blocker                 = !available ? 'needs-technology'
      : program === 'high-tax' ? null
      : !funded ? 'not-funded' : null;
    return Object.freeze({program, requires, available, funded, blocker});
  }));
}

// The territory implication: only from real route data. With no route data, the town's territory is unknown, and nothing is implied.
export function territoryOf(t              , ctx               , programs                               )                                                                 {
  if (ctx.routedTowns === null) return {territory: 'route-data-absent', implication: ''};
  if (ctx.routedTowns.includes(t.town)) return {territory: 'connected', implication: ''};
  const roads = programs.find(p => p.program === 'roads') ;
  return {territory: 'isolated', implication: roads.funded
    ? 'Isolated from routes; the funded roads program applies.'
    : 'Isolated from routes; the roads program is not funded, so the isolation penalty applies.'};
}

// Declares one realm: every town, its food, industry, housing, and territory, and the realm's programs.
export function declareRealm(realm        , towns                         , ctx               )                   {
  for (const t of towns) if (!validTown(t)) throw new Error(`invalid town ${t.realm}.${t.town}`);
  const programs = programsOf(ctx);
  const rows                    = towns.map(t => {
    const territory = territoryOf(t, ctx, programs);
    return Object.freeze({realm: t.realm, town: t.town, food: foodOf(t, ctx.season), industry: industryOf(t),
      housing: housingOf(t), territory: territory.territory, territoryImplication: territory.implication});
  });
  const sum = (f                                ) => rows.reduce((a, r) => a + f(r), 0);
  return Object.freeze({realm, towns: Object.freeze(rows), programs, foodGap: sum(r => r.food.gap),
    oreNeed: sum(r => r.industry.oreNeed), timberNeed: sum(r => r.industry.timberNeed)});
}

