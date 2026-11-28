// Pure, read-only forecast of the next advance, for player guidance. Nothing here changes state or rules.
// Phase order it reproduces (RulesV2 season, then V4 effects):
//   1. production, then industry workshop (ore and wood into tools)
//   2. food consumption (met demand; unmet demand is a shortage)
//   3. migration and deaths (do not change stock)
//   4. growth and housing (changes population, so the reserve)
//   5. links: origins pay upkeep (3 wood, 1 tool) per dispatch, keep next season's food reserve,
//      and send at most 2 units into the receiver's storage headroom (cap 40)
//   6. V4 effects after the season (granaries +1 food; toolmaking; logistics refund)
// Shipments and effects happen after consumption, so this season's imports never cover this season's shortage.
// `oracleAdvance` runs the real rules on a copy, so shipment amounts are exact, not estimated.
                                                  
                                                    
                                                    
import {rulesV4} from './rules.mjs';
import {analyzeSettlement, foodDemand, seasonForTick} from '../economy.mjs';
import {
  GROWTH_FOOD_MARGIN,
  HOUSING_BUFFER,
  HOUSING_STONE_COST,
  MAX_HOUSING,
  WORKSHOP_INPUT_COST,
  WORKSHOP_LABOR_DIVISOR,
} from '../balance.mjs';
import {ROAD_CAPACITY} from '../../m3-contracts.mjs';
import {MIGRATION_PEOPLE, STORAGE_CAP, TOOLS_TARGET, UPKEEP_TOOLS, UPKEEP_WOOD} from '../v2/balance.mjs';

                                       
                                                 

                                    
               
                                                                                                                     
                                                                                          
                                                              
                                                                                                               
                                                                                                      
                                                                                      
                                                                              
                                                                            
                           
   

// The links-phase view of every town, replaying RulesV2 phases 1 to 2b in order:
// production, workshop, consumption, migration (one person to the first town with housing and rations, else
// shortage deaths), then growth. Stock is what the links phase sees; the reserve uses the final population.
export function preLinks(state         )                         {
  const season = seasonForTick(state.tick);
  const nextSeason = seasonForTick(state.tick + 1);
  const v1 = {...state, rulesVersion: 1}                                                      ;
  const work = state.settlements.map(town => {
    const b = analyzeSettlement(v1, town, season);
    const stock         = {...town.stock};
    for (const r of Object.keys(stock)              ) stock[r] += b.produced[r];
    if (town.priority === 'industry') {
      const capacity = Math.floor(town.labor / WORKSHOP_LABOR_DIVISOR);
      const runs = Math.min(
        capacity,
        Math.floor(stock.ore / WORKSHOP_INPUT_COST),
        Math.floor(stock.wood / WORKSHOP_INPUT_COST),
        Math.max(0, TOOLS_TARGET - stock.tools),
      );
      stock.ore -= runs * WORKSHOP_INPUT_COST;
      stock.wood -= runs * WORKSHOP_INPUT_COST;
      stock.tools += runs;
    }
    const met = Math.min(stock.food, b.demand);
    stock.food -= met;
    return {town, stock, producedFood: b.produced.food, demand: b.demand, unmet: b.demand - met,
      population: town.population, housing: town.housing, migratesOut: false, migratesIn: false, growsThisSeason: false};
  });
  // Migration, in the rules' order. A short town with more than one person sends one person to the first other town
  // that has spare housing and rations for the newcomer; otherwise the shortage kills floor(unmet / 2), never below one.
  const arrived = work.map(() => false);
  work.forEach((w, i) => {
    if (w.unmet === 0) return;
    const canLeave = w.population > MIGRATION_PEOPLE;
    let target = -1;
    for (let j = 0; j < work.length && target < 0 && canLeave; j++) {
      if (j === i || arrived[j]) continue;
      const other = work[j];
      if (other.population + MIGRATION_PEOPLE > other.housing) continue;
      if (other.stock.food < foodDemand(other.population + MIGRATION_PEOPLE, state.tiles[other.town.tile].climate, season)) continue;
      target = j;
    }
    if (target >= 0) {
      w.population -= MIGRATION_PEOPLE;
      w.migratesOut = true;
      work[target].population += MIGRATION_PEOPLE;
      work[target].migratesIn = true;
      arrived[target] = true;
    } else {
      w.population = Math.max(1, w.population - Math.floor(w.unmet / 2));
    }
  });
  // Growth and housing under the growth priority, on the post-migration population.
  return Object.freeze(work.map(w => {
    const stock = {...w.stock};
    let housing = w.housing;
    let population = w.population;
    let grows = false;
    if (w.town.priority === 'growth') {
      if (stock.stone >= HOUSING_STONE_COST && housing < Math.min(MAX_HOUSING, population + HOUSING_BUFFER)) {
        stock.stone -= HOUSING_STONE_COST;
        housing += 1;
      }
      if (w.unmet === 0 && population < housing && stock.food >= population + GROWTH_FOOD_MARGIN) {
        population += 1;
        grows = true;
      }
    }
    return Object.freeze({
      town: w.town.id,
      stock: Object.freeze(stock),
      producedFood: w.producedFood,
      demand: w.demand,
      unmet: w.unmet,
      population,
      nextReserve: foodDemand(population, state.tiles[w.town.tile].climate, nextSeason),
      migratesOut: w.migratesOut,
      migratesIn: w.migratesIn,
      growsThisSeason: grows,
    });
  }));
}

                                                                                  

// The real rules' next advance, run on a copy. Null only if the state would be refused as invalid.
export function oracleAdvance(state         )                      {
  const r = rulesV4.apply(state, {kind: 'advance'});
  return r.ok ? {state: r.state, events: r.events} : null;
}

// Shipments from one origin, read from the real rules' events.
export function shipmentsFrom(events                    , town        ) {
  return events.filter((e)                                            => e.kind === 'shipment' && e.from === town);
}


                                       
               
               
             
                     
                                                                          
                                                                         
   

// Replays the links phase (RulesV2 phase 3) on the pre-shipment stocks. Roads are processed in stored order, with
// live stock, so one origin's roads share its surplus exactly as the rules do. Imports received earlier in the
// same phase reduce the receiver's headroom but are never re-sent (origin availability is frozen up front).
export function predictShipments(state         )                            {
  const pre = preLinks(state);
  const index = new Map(state.settlements.map((s, i) => [s.id, i]));
  const live = pre.map(p => ({...p.stock})          );
  const frozen = pre.map(p => {
    const b = {food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0}          ;
    for (const r of Object.keys(b)              ) b[r] = Math.max(0, p.stock[r] - (r === 'food' ? p.nextReserve : 0));
    return b;
  });
  const committed = pre.map(() => ({food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0})          );
  return Object.freeze(state.network.roads.map(road => {
    const o = index.get(road.from) ;
    const d = index.get(road.to) ;
    const r = road.resource;
    const origin = live[o];
    const reserve = r === 'food' ? pre[o].nextReserve : 0;
    const headroom = Math.max(0, STORAGE_CAP - live[d][r]);
    let amount = Math.min(
      ROAD_CAPACITY,
      frozen[o][r] - committed[o][r],
      origin[r] - reserve,
      headroom,
    );
    if (r === 'wood') amount = Math.min(amount, origin.wood - UPKEEP_WOOD);
    if (r === 'tools') amount = Math.min(amount, origin.tools - UPKEEP_TOOLS);
    if (amount >= 1 && origin.wood >= UPKEEP_WOOD && origin.tools >= UPKEEP_TOOLS) {
      origin.wood -= UPKEEP_WOOD;
      origin.tools -= UPKEEP_TOOLS;
      origin[r] -= amount;
      live[d][r] += amount;
      committed[o][r] += amount;
      return Object.freeze({road: road.id, from: road.from, to: road.to, resource: r, amount, reason: `sends ${amount} ${r}`});
    }
    let reason        ;
    if (origin.wood < UPKEEP_WOOD) reason = `needs ${UPKEEP_WOOD} wood before shipping (has ${origin.wood})`;
    else if (origin.tools < UPKEEP_TOOLS) reason = `needs ${UPKEEP_TOOLS} tool before shipping (has ${origin.tools})`;
    else if (r === 'food' && origin.food - reserve <= 0) {
      reason = `food is kept for next season (reserve ${reserve}, has ${origin.food})`;
    } else if (origin[r] <= (r === 'wood' ? UPKEEP_WOOD : 0) || (r === 'wood' && origin.wood <= UPKEEP_WOOD)) {
      reason = `no ${r} to send after upkeep (has ${origin[r]})`;
    } else if (headroom <= 0) {
      reason = `receiver storage for ${r} is full (${STORAGE_CAP})`;
    } else {
      reason = `shares ${r} with another road from this town`;
    }
    return Object.freeze({road: road.id, from: road.from, to: road.to, resource: r, amount: 0, reason});
  }));
}
