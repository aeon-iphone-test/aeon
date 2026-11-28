// RulesV2: pure two-town flow. Founding and priority run through the unchanged v1 rules via the
// adapter; road commands and the season run here. One result per call; revision and tick belong to
// the engine. Advance events are stamped at previous tick + 1.
                                                                        
import {
  NETWORK_MAX_DISTANCE,
  NETWORK_MAX_ROADS,
  ROAD_CAPACITY,
  TRADED_RESOURCES,
} from '../../m3-contracts.mjs';
                                                                                                                  
import {EARLY_TOWN} from '../balance.mjs';
import {gameplayRules, stateProblem} from '../rules.mjs';
import {fromV1, toV1} from './adapter.mjs';
import {NETWORK_GOAL} from './balance.mjs';
import {advanceSeason} from './season.mjs';

const invalidCommand = (message        )            => ({ok: false, code: 'invalid-command', message});
const illegal = (message        )            => ({ok: false, code: 'illegal-action', message});
const invalidState = (message        )            => ({ok: false, code: 'invalid-state', message});
const isSafeCount = (n         )              => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const isTraded = (r         )                      => (TRADED_RESOURCES                      ).includes(r);

// Fail-closed network checks, layered on the v1 state checks.
function networkProblem(state         )                {
  const net = state.network;
  if (state.rulesVersion !== 2) return 'Unsupported rules version.';
  if (net.goal !== 'connect-towns' && net.goal !== 'achieved') return 'Unknown network goal.';
  if (net.roads.length > NETWORK_MAX_ROADS) return 'Too many roads.';
  const byId = new Map(state.settlements.map(s => [s.id, s]));
  const pairs = new Set        ();
  const ids = new Set        ();
  for (const road of net.roads) {
    if (ids.has(road.id)) return 'Duplicate road id.';
    ids.add(road.id);
    const from = byId.get(road.from);
    const to = byId.get(road.to);
    if (!from || !to || from.id === to.id) return 'Road endpoints are invalid.';
    const key = road.from + '>' + road.to;
    if (pairs.has(key)) return 'Duplicate directed road.';
    pairs.add(key);
    if (!isTraded(road.resource)) return 'Unknown road resource.';
    if (road.capacity !== ROAD_CAPACITY) return 'Malformed road capacity.';
    if (!isSafeCount(road.lastSent)) return 'Malformed road history.';
    const a = state.tiles[from.tile];
    const b = state.tiles[to.tile];
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > NETWORK_MAX_DISTANCE) return 'Road exceeds maximum distance.';
  }
  for (const [id, n] of Object.entries(net.deliveredOre)) {
    if (!byId.has(id) || !isSafeCount(n)) return 'Malformed delivered ore.';
  }
  return null;
}

export function stateV2Problem(state         )                {
  const v1Problem = stateProblem(toV1(state));
  return v1Problem ?? networkProblem(state);
}

function commandProblem(command         )                {
  if (typeof command !== 'object' || command === null) return 'Command must be an object.';
  const c = command                           ;
  switch (c.kind) {
    case 'road-connect':
      return typeof c.from === 'string' && typeof c.to === 'string' && isTraded(c.resource)
        ? null : 'Road connect needs two town ids and a traded resource.';
    case 'road-resource':
      return typeof c.road === 'string' && isTraded(c.resource) ? null : 'Road resource needs a road id and a traded resource.';
    default:
      return null;
  }
}

function roadConnect(state         , c                                            )            {
  const from = state.settlements.find(s => s.id === c.from);
  const to = state.settlements.find(s => s.id === c.to);
  if (!from || !to) return illegal('Choose two existing towns.');
  if (from.id === to.id) return illegal('A road needs two distinct towns.');
  if (state.network.roads.some(r => r.from === from.id && r.to === to.id)) {
    return illegal('That directed route already exists.');
  }
  if (state.network.roads.length >= NETWORK_MAX_ROADS) return illegal('The road network is full.');
  const distance = Math.abs(state.tiles[from.tile].x - state.tiles[to.tile].x)
    + Math.abs(state.tiles[from.tile].y - state.tiles[to.tile].y);
  if (distance > NETWORK_MAX_DISTANCE) return illegal('Towns are too far apart for a road.');
  const road       = Object.freeze({
    id: from.id + '>' + to.id, from: from.id, to: to.id, resource: c.resource, capacity: 2, lastSent: 0,
  });
  return {
    ok: true,
    state: Object.freeze({...state, network: Object.freeze({...state.network, roads: Object.freeze([...state.network.roads, road])})}),
    events: Object.freeze([]),
  };
}

function roadResource(state         , c                                             )            {
  const road = state.network.roads.find(r => r.id === c.road);
  if (!road) return illegal('Select an existing road.');
  if (road.resource === c.resource) return illegal('Road already carries that resource.');
  const roads = state.network.roads.map(r => r.id === c.road ? Object.freeze({...r, resource: c.resource, lastSent: 0}) : r);
  return {
    ok: true,
    state: Object.freeze({...state, network: Object.freeze({...state.network, roads: Object.freeze(roads)})}),
    events: Object.freeze([]),
  };
}

// Objective phase: Early Town (unchanged v1 semantics) then the Network goal.
function objectives(state         , eventTick        , prior                    )                                               {
  let next = state;
  const events            = [...prior];
  if (next.objective === 'early-town') {
    const reached = next.settlements.find((s            ) =>
      s.population >= EARLY_TOWN.population && s.housing >= EARLY_TOWN.housing &&
      s.stock.food >= EARLY_TOWN.food && s.stock.tools >= EARLY_TOWN.tools);
    if (reached) {
      next = Object.freeze({...next, objective: 'achieved'});
      events.push({kind: 'objective', tick: eventTick, settlement: reached.id}             );
    }
  }
  if (next.network.goal === 'connect-towns') {
    const reached = next.settlements.find(s =>
      (next.network.deliveredOre[s.id] ?? 0) >= NETWORK_GOAL.ore &&
      s.stock.tools >= NETWORK_GOAL.tools && s.stock.food >= NETWORK_GOAL.food);
    if (reached) {
      next = Object.freeze({...next, network: Object.freeze({...next.network, goal: 'achieved'         })});
      events.push({kind: 'network-goal', tick: eventTick, settlement: reached.id});
    }
  }
  return {state: next, events: Object.freeze(events)};
}

function applyCommand(state         , command           )            {
  switch (command.kind) {
    case 'found':
    case 'priority': {
      const r = gameplayRules.apply(toV1(state), command           );
      if (!r.ok) return r;
      const next = fromV1(r.state, state.network);
      const done = objectives(next, state.tick, [...r.events]);
      return {ok: true, state: done.state, events: done.events};
    }
    case 'road-connect':
    case 'road-resource': {
      const r = command.kind === 'road-connect' ? roadConnect(state, command) : roadResource(state, command);
      if (!r.ok) return r;
      const done = objectives(r.state, state.tick, []);
      return {ok: true, state: done.state, events: done.events};
    }
    case 'advance': {
      const season = advanceSeason(state);
      const done = objectives(season.state, state.tick + 1, season.events);
      return {ok: true, state: done.state, events: done.events};
    }
  }
}

export const rulesV2          = Object.freeze({
  apply(state         , command           )            {
    try {
      const problem = stateV2Problem(state);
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
