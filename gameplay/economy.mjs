// Pure economy helpers for GameplayRules. No state mutation, no I/O, no randomness.
                                                                                          
import {
  FERTILITY_FOOD_DIVISOR,
  FOOD_SEASON,
  LABOR_RATE,
  MATERIAL_SEASON,
  PRIORITY_LEAD,
  PRIORITY_SHARES,
  RATION_SEASON,
  SEASONS,
  TERRAIN_YIELD,
  TERRITORY_RADIUS,
              
} from './balance.mjs';

export const PLAYER_ID = 'player';
                                                        

export function seasonForTick(tick        )         {
  return SEASONS[tick % SEASONS.length];
}

export function chebyshev(a      , b      )         {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

// Tiles the settlement works: owned by the player within the territory radius, in tile-id order.
export function territory(state           , settlement            )                  {
  const centre = state.tiles[settlement.tile];
  return Object.freeze(state.tiles.filter(t =>
    t.owner === PLAYER_ID && chebyshev(t, centre) <= TERRITORY_RADIUS));
}

// Unscaled base output of one tile for one land resource (integer).
export function tileBase(tile      , resource          )         {
  if (resource === 'food') {
    const divisor = FERTILITY_FOOD_DIVISOR[tile.terrain];
    return (TERRAIN_YIELD[tile.terrain].food ?? 0) + (divisor ? Math.floor(tile.fertility / divisor) : 0);
  }
  if (resource === 'wood' || resource === 'stone' || resource === 'ore') {
    return TERRAIN_YIELD[tile.terrain][resource] ?? 0;
  }
  return 0;
}

// Seasonal percent for one tile and resource, from the tile's own climate.
export function seasonPercent(tile      , resource          , season        )         {
  const i = SEASONS.indexOf(season);
  return resource === 'food' ? FOOD_SEASON[tile.climate][i] : MATERIAL_SEASON[tile.climate][i];
}

// Potential land output by resource: scaled numerator summed over tiles, then one
// integer division toward zero. Knowledge has no land source (labour only).
export function potentials(state           , settlement            , season        )         {
  const numerator                           = {food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0};
  for (const tile of territory(state, settlement)) {
    for (const r of ['food', 'wood', 'stone', 'ore']         ) {
      numerator[r] += tileBase(tile, r) * seasonPercent(tile, r, season);
    }
  }
  return Object.freeze({
    food: Math.floor(numerator.food / 100),
    wood: Math.floor(numerator.wood / 100),
    stone: Math.floor(numerator.stone / 100),
    ore: Math.floor(numerator.ore / 100),
    tools: 0,
    knowledge: 0,
  });
}

// Labour split by priority. Floor shares; the remainder goes to the lead resource so the total is exact.
export function allocateLabor(priority          , labor        )         {
  const shares = PRIORITY_SHARES[priority];
  const total = Object.values(shares).reduce((sum, n) => sum + (n ?? 0), 0);
  const alloc                           = {food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0};
  let used = 0;
  for (const resource of Object.keys(shares)              ) {
    const part = Math.floor((labor * (shares[resource] ?? 0)) / total);
    alloc[resource] = part;
    used += part;
  }
  alloc[PRIORITY_LEAD[priority]] += labor - used;
  return Object.freeze(alloc);
}

// Production = min(land potential, labour capacity). Knowledge is labour-limited only.
export function produce(potential        , alloc        )         {
  const out                           = {food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0};
  out.food = Math.min(potential.food, alloc.food * LABOR_RATE.food);
  out.wood = Math.min(potential.wood, alloc.wood * LABOR_RATE.wood);
  out.stone = Math.min(potential.stone, alloc.stone * LABOR_RATE.stone);
  out.ore = Math.min(potential.ore, alloc.ore * LABOR_RATE.ore);
  out.knowledge = alloc.knowledge * LABOR_RATE.knowledge;
  return Object.freeze(out);
}

// Food demand for a population this season, in whole units (toward zero).
export function foodDemand(population        , climate         , season        )         {
  return Math.floor((population * RATION_SEASON[climate][SEASONS.indexOf(season)]) / 100);
}

                                            
                    
                
                   
                 
              
                
   

// Diagnostic view of one settlement's season, used by the rules and by tests.
export function analyzeSettlement(state           , settlement            , season        )                      {
  const tile = state.tiles[settlement.tile];
  const potential = potentials(state, settlement, season);
  const alloc = allocateLabor(settlement.priority, settlement.labor);
  const produced = produce(potential, alloc);
  const demand = foodDemand(settlement.population, tile.climate, season);
  const available = settlement.stock.food + produced.food;
  const met = Math.min(available, demand);
  return Object.freeze({potential, alloc, produced, demand, met, unmet: demand - met});
}
