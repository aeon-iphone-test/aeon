// GameplayRules v1. Pure: one Outcome per call, no mutation of the input state,
// no wall clock, no randomness, no I/O. The engine owns revision and tick:
// this module never changes either field. Advance events carry tick = state.tick + 1.
import {RESOURCES} from '../contracts.mjs';
             
               
          
          
            
                
            
          
           
           
             
        
          
                          
import {
  EARLY_TOWN,
  FOUNDABLE_TERRAIN,
  HOUSING_BUFFER,
  HOUSING_STONE_COST,
  GROWTH_FOOD_MARGIN,
  MAX_HOUSING,
  MAX_NAME_LENGTH,
  MIN_FOUNDING_SPACING,
  MIN_NAME_LENGTH,
  PRIORITY_SHARES,
  RULES_VERSION,
  START_HOUSING,
  START_POPULATION,
  START_STOCK,
  TERRAIN_YIELD,
  TERRITORY_RADIUS,
  WORKSHOP_INPUT_COST,
  WORKSHOP_LABOR_DIVISOR,
  laborFor,
} from './balance.mjs';
import {
  PLAYER_ID,
  analyzeSettlement,
  chebyshev,
  seasonForTick,
} from './economy.mjs';

const CLIMATES                     = Object.freeze(['dry', 'temperate', 'cold']);
const TERRAINS = Object.keys(TERRAIN_YIELD)             ;
const PRIORITIES = Object.keys(PRIORITY_SHARES)              ;

const isSafeCount = (n         )              =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

const invalidCommand = (message        )          => ({ok: false, code: 'invalid-command', message});
const illegal = (message        )          => ({ok: false, code: 'illegal-action', message});
const invalidState = (message        )          => ({ok: false, code: 'invalid-state', message});

// Fail-closed structural and semantic checks on an incoming state.
export function stateProblem(state           )                {
  if (state.contract !== 1) return 'Unsupported contract version.';
  if (state.rulesVersion !== RULES_VERSION) return 'Unsupported rules version.';
  const {width, height} = state.config;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) return 'Invalid map size.';
  if (state.tiles.length !== width * height) return 'Tile count does not match map size.';
  if (!isSafeCount(state.tick) || !isSafeCount(state.revision)) return 'Invalid clock.';
  if (state.objective !== 'early-town' && state.objective !== 'achieved') return 'Invalid objective.';

  for (let i = 0; i < state.tiles.length; i++) {
    const t = state.tiles[i];
    if (t.id !== i || t.x !== i % width || t.y !== Math.floor(i / width)) return 'Tile identity is not row-major.';
    if (!TERRAINS.includes(t.terrain) || !CLIMATES.includes(t.climate)) return 'Unknown terrain or climate.';
    if (!isSafeCount(t.fertility) || t.fertility > 100) return 'Fertility out of range.';
    if (t.owner !== null && typeof t.owner !== 'string') return 'Invalid tile owner.';
  }

  const seenIds = new Set        ();
  const seenTiles = new Set        ();
  for (const s of state.settlements) {
    if (seenIds.has(s.id) || seenTiles.has(s.tile)) return 'Duplicate settlement.';
    seenIds.add(s.id);
    seenTiles.add(s.tile);
    if (!isSafeCount(s.tile) || s.tile >= state.tiles.length) return 'Settlement tile out of range.';
    if (state.tiles[s.tile].owner !== PLAYER_ID) return 'Settlement tile is not owned by the player.';
    if (!isSafeCount(s.population) || s.population < 1) return 'Settlement population must be at least 1.';
    if (!isSafeCount(s.labor) || s.labor > s.population) return 'Settlement labour out of range.';
    if (!isSafeCount(s.housing) || s.population > s.housing) return 'Population exceeds housing.';
    if (!PRIORITIES.includes(s.priority)) return 'Unknown priority.';
    for (const r of RESOURCES) if (!isSafeCount(s.stock[r])) return 'Stock out of range.';
  }
  return null;
}

function commandProblem(command         )                {
  if (typeof command !== 'object' || command === null) return 'Command must be an object.';
  const c = command                           ;
  switch (c.kind) {
    case 'found':
      return Number.isSafeInteger(c.tile) && typeof c.name === 'string' ? null : 'Found needs an integer tile and a name.';
    case 'priority':
      return typeof c.settlement === 'string' && PRIORITIES.includes(c.priority            )
        ? null : 'Priority needs a settlement and a known priority.';
    case 'advance':
      return null;
    default:
      return 'Unsupported command.';
  }
}

function found(state           , c                                   )          {
  const tileIndex = c.tile;
  if (tileIndex < 0 || tileIndex >= state.tiles.length) return illegal('Choose a tile on the map.');
  const centre = state.tiles[tileIndex];
  const name = c.name.trim();
  if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
    return invalidCommand(`Settlement names need ${MIN_NAME_LENGTH} to ${MAX_NAME_LENGTH} characters.`);
  }
  if (!(FOUNDABLE_TERRAIN                      ).includes(centre.terrain)) {
    return illegal('Settlements need plain, forest or hill land.');
  }
  if (centre.owner !== null || state.settlements.some(s => s.tile === tileIndex)) {
    return illegal('Choose an unclaimed tile.');
  }
  for (const s of state.settlements) {
    if (chebyshev(state.tiles[s.tile], centre) < MIN_FOUNDING_SPACING) {
      return illegal('Found new settlements further from existing ones.');
    }
  }

  const tiles = state.tiles.map(t => {
    if (chebyshev(t, centre) <= TERRITORY_RADIUS && t.owner === null) {
      return Object.freeze({...t, owner: PLAYER_ID});
    }
    return t;
  });
  const town             = Object.freeze({
    id: 'town-' + tileIndex,
    tile: tileIndex,
    name,
    population: START_POPULATION,
    labor: laborFor(START_POPULATION),
    housing: START_HOUSING,
    priority: 'food',
    stock: Object.freeze({...START_STOCK}),
  });
  const events              = [{kind: 'founded', tick: state.tick, settlement: town.id}];
  return {
    ok: true,
    state: Object.freeze({...state, tiles: Object.freeze(tiles), settlements: Object.freeze([...state.settlements, town])}),
    events: Object.freeze(events),
  };
}

function setPriority(state           , c                                      )          {
  const target = state.settlements.find(s => s.id === c.settlement);
  if (!target) return illegal('Select a settlement first.');
  if (target.priority === c.priority) return illegal('Settlement already has that priority.');
  const settlements = state.settlements.map(s =>
    s.id === c.settlement ? Object.freeze({...s, priority: c.priority}) : s);
  return {
    ok: true,
    state: Object.freeze({...state, settlements: Object.freeze(settlements)}),
    events: Object.freeze([{kind: 'priority', tick: state.tick, settlement: c.settlement}             ]),
  };
}

// One season: production, consumption, migration (growth, housing, deaths), then milestones.
function advance(state           )          {
  const season = seasonForTick(state.tick);
  const eventTick = state.tick + 1;
  const events              = [];
  let knowledgeGained = 0;

  const settlements = state.settlements.map(s => {
    const b = analyzeSettlement(state, s, season);

    const stock                           = {...s.stock};
    stock.food += b.produced.food;
    stock.wood += b.produced.wood;
    stock.stone += b.produced.stone;
    stock.ore += b.produced.ore;
    stock.knowledge += b.produced.knowledge;
    knowledgeGained += b.produced.knowledge;

    // Consumption: food ledger is produced minus met demand; unmet demand is a shortage.
    const foodBeforeConsumption = stock.food;
    const met = Math.min(foodBeforeConsumption, b.demand);
    stock.food = foodBeforeConsumption - met;
    const unmet = b.demand - met;

    // Workshop: industry priority turns ore and wood into tools.
    if (s.priority === 'industry') {
      const capacity = Math.floor(s.labor / WORKSHOP_LABOR_DIVISOR);
      const runs = Math.min(
        capacity,
        Math.floor(stock.ore / WORKSHOP_INPUT_COST),
        Math.floor(stock.wood / WORKSHOP_INPUT_COST),
      );
      stock.ore -= runs * WORKSHOP_INPUT_COST;
      stock.wood -= runs * WORKSHOP_INPUT_COST;
      stock.tools += runs;
    }

    // Migration: unmet food causes deaths (toward zero), never below one resident.
    let population = Math.max(1, s.population - Math.floor(unmet / 2));
    let housing = s.housing;

    // Growth priority builds one housing unit per season and grows population with a food reserve.
    if (s.priority === 'growth') {
      if (stock.stone >= HOUSING_STONE_COST && housing < Math.min(MAX_HOUSING, population + HOUSING_BUFFER)) {
        stock.stone -= HOUSING_STONE_COST;
        housing += 1;
      }
      if (unmet === 0 && population < housing && stock.food >= population + GROWTH_FOOD_MARGIN) {
        population += 1;
      }
    }

    const next             = Object.freeze({
      ...s,
      population,
      labor: laborFor(population),
      housing,
      stock: Object.freeze(stock         ),
    });

    for (const resource of RESOURCES) {
      const delta = stock[resource] - s.stock[resource];
      if (delta !== 0) events.push({kind: 'stock', tick: eventTick, settlement: s.id, resource, delta});
    }
    if (unmet > 0) events.push({kind: 'shortage', tick: eventTick, settlement: s.id, resource: 'food', delta: -unmet});
    return next;
  });

  const civilizations                 = state.civilizations.map(c =>
    c.id === PLAYER_ID ? Object.freeze({...c, knowledge: c.knowledge + knowledgeGained}) : c);

  return {
    ok: true,
    state: Object.freeze({
      ...state,
      settlements: Object.freeze(settlements),
      civilizations: Object.freeze(civilizations),
    }),
    events: Object.freeze(events),
  };
}

// Milestones phase: Early Town is reached when a settlement meets every threshold.
function milestone(state           , eventTick        , prior                      )                                                   {
  if (state.objective !== 'early-town') return {state, events: prior};
  const reached = state.settlements.find(s =>
    s.population >= EARLY_TOWN.population &&
    s.housing >= EARLY_TOWN.housing &&
    s.stock.food >= EARLY_TOWN.food &&
    s.stock.tools >= EARLY_TOWN.tools);
  if (!reached) return {state, events: prior};
  return {
    state: Object.freeze({...state, objective: 'achieved'}),
    events: Object.freeze([...prior, {kind: 'objective', tick: eventTick, settlement: reached.id}             ]),
  };
}

function applyCommand(state           , command         )          {
  let result         ;
  switch (command.kind) {
    case 'found': result = found(state, command); break;
    case 'priority': result = setPriority(state, command); break;
    case 'advance': result = advance(state); break;
  }
  if (!result.ok) return result;
  const eventTick = command.kind === 'advance' ? state.tick + 1 : state.tick;
  const after = milestone(result.state, eventTick, result.events);
  return {ok: true, state: after.state, events: after.events};
}

export const gameplayRules                = Object.freeze({
  apply(state           , command         )          {
    try {
      const problem = stateProblem(state);
      if (problem) return invalidState(problem);
      const bad = commandProblem(command);
      if (bad) return invalidCommand(bad);
      return applyCommand(state, command);
    } catch {
      // Fail closed: an unexpected fault never yields a partial state.
      return invalidState('Rules could not evaluate this state.');
    }
  },
});
