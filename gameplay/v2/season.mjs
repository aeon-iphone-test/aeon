// RulesV2 season: production and consumption, migration, links, then the objective phase
// (the objective lives in rules.mts). Pure: no mutation of input, no randomness, no I/O.
// The advance is stamped at tick + 1; revision and tick are owned by the engine.
import {RESOURCES} from '../../contracts.mjs';
                                                              
import {ROAD_CAPACITY} from '../../m3-contracts.mjs';
                                                                                   
import {
  GROWTH_FOOD_MARGIN,
  HOUSING_BUFFER,
  HOUSING_STONE_COST,
  MAX_HOUSING,
  WORKSHOP_INPUT_COST,
  WORKSHOP_LABOR_DIVISOR,
  laborFor,
} from '../balance.mjs';
import {analyzeSettlement, foodDemand, seasonForTick} from '../economy.mjs';
import {MIGRATION_PEOPLE, STORAGE_CAP, TOOLS_TARGET, UPKEEP_TOOLS, UPKEEP_WOOD} from './balance.mjs';
import {toV1} from './adapter.mjs';

                                       
const zero = ()         => ({food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0});

// Per-resource integer accounting for one season. Transfers net to zero across towns.
// Conservation: for each resource, total stock change = produced - consumed - upkeep - workshopIn + workshopOut - housing.
                                     
                                                                                              
                                                                 
   

                                                                                                        

             
                         
                
                     
                  
                
                 
  

export function advanceSeason(state         )               {
  const v1 = toV1(state);
  const season = seasonForTick(state.tick);
  const nextSeason = seasonForTick(state.tick + 1);
  const eventTick = state.tick + 1;
  const events            = [];
  const ledger = {
    produced: zero(), consumed: zero(), upkeep: zero(), workshopIn: zero(), workshopOut: zero(),
    housing: zero(), transferredOut: zero(), transferredIn: zero(),
  };
  const index = new Map                (state.settlements.map((s, i) => [s.id, i]));

  // Phase 1: production, workshop, then food consumption.
  const work         = state.settlements.map(s => {
    const b = analyzeSettlement(v1, s, season);
    const stock         = {...s.stock};
    for (const r of RESOURCES) {
      stock[r] += b.produced[r];
      ledger.produced[r] += b.produced[r];
    }
    if (s.priority === 'industry') {
      const capacity = Math.floor(s.labor / WORKSHOP_LABOR_DIVISOR);
      const runs = Math.min(
        capacity,
        Math.floor(stock.ore / WORKSHOP_INPUT_COST),
        Math.floor(stock.wood / WORKSHOP_INPUT_COST),
        Math.max(0, TOOLS_TARGET - stock.tools),
      );
      stock.ore -= runs * WORKSHOP_INPUT_COST;
      stock.wood -= runs * WORKSHOP_INPUT_COST;
      stock.tools += runs;
      ledger.workshopIn.ore += runs * WORKSHOP_INPUT_COST;
      ledger.workshopIn.wood += runs * WORKSHOP_INPUT_COST;
      ledger.workshopOut.tools += runs;
    }
    const met = Math.min(stock.food, b.demand);
    stock.food -= met;
    ledger.consumed.food += met;
    return {settlement: s, stock, population: s.population, housing: s.housing, unmet: b.demand - met, demand: b.demand};
  });

  // Phase 2: migration. A town short of food sends one person to the first other town
  // with spare housing and rations for the newcomer; otherwise shortage deaths apply.
  const arrived            = work.map(() => false);
  work.forEach((w, i) => {
    const s = w.settlement;
    if (w.unmet === 0) return;
    events.push({kind: 'shortage', tick: eventTick, settlement: s.id, resource: 'food', delta: -w.unmet});
    let target = -1;
    const canLeave = w.population > MIGRATION_PEOPLE;
    for (let j = 0; j < work.length && target < 0 && canLeave; j++) {
      if (j === i || arrived[j]) continue;
      const other = work[j];
      if (other.population + MIGRATION_PEOPLE > other.housing) continue;
      const rations = foodDemand(other.population + MIGRATION_PEOPLE, state.tiles[other.settlement.tile].climate, season);
      if (other.stock.food < rations) continue;
      target = j;
    }
    if (target >= 0) {
      const other = work[target];
      w.population -= MIGRATION_PEOPLE;
      other.population += MIGRATION_PEOPLE;
      arrived[target] = true;
      events.push({kind: 'migration', tick: eventTick, from: s.id, to: other.settlement.id, people: MIGRATION_PEOPLE});
    } else {
      const deaths = Math.floor(w.unmet / 2);
      w.population = Math.max(1, w.population - deaths);
    }
  });

  // Phase 2b: growth and housing under the growth priority, on post-migration population.
  work.forEach(w => {
    const s = w.settlement;
    if (s.priority !== 'growth') return;
    if (w.stock.stone >= HOUSING_STONE_COST && w.housing < Math.min(MAX_HOUSING, w.population + HOUSING_BUFFER)) {
      w.stock.stone -= HOUSING_STONE_COST;
      ledger.housing.stone += HOUSING_STONE_COST;
      w.housing += 1;
    }
    if (w.unmet === 0 && w.population < w.housing && w.stock.food >= w.population + GROWTH_FOOD_MARGIN) {
      w.population += 1;
    }
  });

  // Phase 3: links. Each road is processed in stored order. Pre-shipment availability per origin and
  // resource is frozen before any transfer: stock minus next season's food demand (food only), so imports
  // received this tick are never re-sent. A road dispatches only if it can move at least one unit: then it
  // pays upkeep (3 wood + 1 tool from its origin, per dispatch), capped by live stock so nothing goes negative.
  const roads         = state.network.roads.map(r => ({...r}));
  const frozen           = work.map(w => {
    const reserveFood = foodDemand(w.population, state.tiles[w.settlement.tile].climate, nextSeason);
    const b = zero();
    for (const r of RESOURCES) b[r] = Math.max(0, w.stock[r] - (r === 'food' ? reserveFood : 0));
    return b;
  });
  const committed           = work.map(() => zero());
  const delivered                         = {...state.network.deliveredOre};
  const shipments = roads.map(road => {
    const o = index.get(road.from)          ;
    const d = index.get(road.to)          ;
    const r                 = road.resource;
    const origin = work[o].stock;
    const reserveFood = r === 'food' ? foodDemand(work[o].population, state.tiles[work[o].settlement.tile].climate, nextSeason) : 0;
    let amount = Math.min(
      ROAD_CAPACITY,
      frozen[o][r] - committed[o][r],
      origin[r] - reserveFood,
      Math.max(0, STORAGE_CAP - work[d].stock[r]),
    );
    if (r === 'wood') amount = Math.min(amount, origin.wood - UPKEEP_WOOD);
    if (r === 'tools') amount = Math.min(amount, origin.tools - UPKEEP_TOOLS);
    if (amount >= 1 && origin.wood >= UPKEEP_WOOD && origin.tools >= UPKEEP_TOOLS) {
      origin.wood -= UPKEEP_WOOD;
      origin.tools -= UPKEEP_TOOLS;
      ledger.upkeep.wood += UPKEEP_WOOD;
      ledger.upkeep.tools += UPKEEP_TOOLS;
      origin[r] -= amount;
      work[d].stock[r] += amount;
      committed[o][r] += amount;
      ledger.transferredOut[r] += amount;
      ledger.transferredIn[r] += amount;
      if (r === 'ore') delivered[road.to] = (delivered[road.to] ?? 0) + amount;
    } else {
      amount = 0;
    }
    events.push({kind: 'shipment', tick: eventTick, road: road.id, from: road.from, to: road.to, resource: r, amount});
    return {...road, lastSent: amount};
  });

  // Phase 4: stock deltas per town and resource, then finalized settlements and civilization knowledge.
  const settlements = work.map(w => {
    const s = w.settlement;
    for (const r of RESOURCES) {
      const delta = w.stock[r] - s.stock[r];
      if (delta !== 0) events.push({kind: 'stock', tick: eventTick, settlement: s.id, resource: r, delta});
    }
    return Object.freeze({
      ...s,
      population: w.population,
      labor: laborFor(w.population),
      housing: w.housing,
      stock: Object.freeze({...w.stock}),
    });
  });
  const knowledge = ledger.produced.knowledge;
  const civilizations = state.civilizations.map(c =>
    c.id === 'player' ? Object.freeze({...c, knowledge: c.knowledge + knowledge}) : c);

  return {
    state: Object.freeze({
      ...state,
      settlements: Object.freeze(settlements),
      civilizations: Object.freeze(civilizations),
      network: Object.freeze({
        ...state.network,
        roads: Object.freeze(shipments),
        deliveredOre: Object.freeze(delivered),
      }),
    }),
    events: Object.freeze(events),
    ledger: Object.freeze({
      produced: Object.freeze(ledger.produced), consumed: Object.freeze(ledger.consumed),
      upkeep: Object.freeze(ledger.upkeep), workshopIn: Object.freeze(ledger.workshopIn),
      workshopOut: Object.freeze(ledger.workshopOut), housing: Object.freeze(ledger.housing),
      transferredOut: Object.freeze(ledger.transferredOut), transferredIn: Object.freeze(ledger.transferredIn),
    }),
  };
}
