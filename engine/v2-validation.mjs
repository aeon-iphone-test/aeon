                                                
import {NETWORK_MAX_DISTANCE, NETWORK_MAX_ROADS, ROAD_CAPACITY, TRADED_RESOURCES} from '../m3-contracts.mjs';
                                                                                     
import {array, integer, MAX_SIDE, record, requireValid, validateCommand, validateEvents, validateState} from './validation.mjs';

const STATE_KEYS = ['contract', 'rulesVersion', 'config', 'revision', 'tick', 'tiles', 'settlements', 'civilizations', 'objective', 'network'];
const ID_LIMIT = 128;
const ROAD_ID_LIMIT = 2 * ID_LIMIT + 1;

function id(value         , max = ID_LIMIT)                  {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0;
}

function commodity(value         )                          {
  return TRADED_RESOURCES.some(resource => resource === value);
}

export function plainArray(value         , max        )                             {
  array(value, max);
  requireValid(Object.getPrototypeOf(value) === Array.prototype, 'Expected a plain array.');
}

export function validateCommandV2(value         )                             {
  record(value, ['kind'], ['from', 'to', 'resource', 'road', 'tile', 'name', 'settlement', 'priority']);
  switch (value.kind) {
    case 'road-connect':
      record(value, ['kind', 'from', 'to', 'resource']);
      requireValid(id(value.from) && id(value.to) && commodity(value.resource), 'Invalid road connection command.');
      return;
    case 'road-resource':
      record(value, ['kind', 'road', 'resource']);
      requireValid(id(value.road, ROAD_ID_LIMIT) && commodity(value.resource), 'Invalid road commodity command.');
      return;
    default:
      validateCommand(value);
  }
}

function distance(state                          , from        , to        )         {
  const a = state.tiles[from];
  const b = state.tiles[to];
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function validateStateV2(value         )                           {
  record(value, STATE_KEYS);
  const {rulesVersion, network, ...base} = value;
  requireValid(rulesVersion === 2, 'Unsupported state rules version.');
  for (const field of [base.tiles, base.settlements, base.civilizations]) {
    requireValid(Array.isArray(field) && Object.getPrototypeOf(field) === Array.prototype, 'Expected a plain array.');
  }
  validateState({...base, rulesVersion: 1});
  // The base shape is identical to v1. The version projection above is only for validation.
  const world = value                      ;
  const towns = new Map(world.settlements.map(town => [town.id, town]));
  record(network, ['roads', 'deliveredOre', 'goal']);
  requireValid(network.goal === 'connect-towns' || network.goal === 'achieved', 'Invalid network goal.');
  plainArray(network.roads, NETWORK_MAX_ROADS);
  const roadIds = new Set        ();
  const pairs = new Map                     ();
  for (const road of network.roads) {
    record(road, ['id', 'from', 'to', 'resource', 'capacity', 'lastSent']);
    const {id: roadId, from, to, resource, capacity, lastSent} = road;
    requireValid(id(roadId, ROAD_ID_LIMIT) && !roadIds.has(roadId) && id(from) && id(to) &&
      from !== to && commodity(resource) && capacity === ROAD_CAPACITY && integer(lastSent, 0, capacity), 'Invalid road.');
    const source = towns.get(from);
    const destination = towns.get(to);
    requireValid(source && destination, 'Unknown road endpoint.');
    requireValid(distance(world, source.tile, destination.tile) <= NETWORK_MAX_DISTANCE, 'Road exceeds maximum distance.');
    const destinations = pairs.get(from) ?? new Set        ();
    requireValid(!destinations.has(to), 'Duplicate directed road.');
    destinations.add(to);
    pairs.set(from, destinations);
    roadIds.add(roadId);
  }

  const ledger = network.deliveredOre;
  requireValid(ledger !== null && typeof ledger === 'object', 'Invalid delivered ore ledger.');
  const keys = Object.keys(ledger);
  requireValid(keys.length <= towns.size + roadIds.size, 'Delivered ore ledger exceeds limit.');
  record(ledger, keys);
  for (const key of keys) {
    requireValid((towns.has(key) || roadIds.has(key)) && integer(ledger[key]), 'Invalid delivered ore entry.');
  }
}

export function legalAction(state         , command           )          {
  switch (command.kind) {
    case 'found': {
      const tile = state.tiles[command.tile];
      return !!tile && tile.terrain !== 'water' && !state.settlements.some(town => town.tile === command.tile);
    }
    case 'priority':
      return state.settlements.some(town => town.id === command.settlement);
    case 'road-resource':
      return state.network.roads.some(road => road.id === command.road);
    case 'road-connect': {
      const from = state.settlements.find(town => town.id === command.from);
      const to = state.settlements.find(town => town.id === command.to);
      return !!from && !!to && from !== to &&
        distance(state, from.tile, to.tile) <= NETWORK_MAX_DISTANCE &&
        state.network.roads.length < NETWORK_MAX_ROADS &&
        !state.network.roads.some(road => road.from === from.id && road.to === to.id);
    }
    case 'advance':
      return true;
  }
}

export function validateTransition(previous         , next         , command           )       {
  requireValid(next.revision === previous.revision && next.tick === previous.tick, 'Rules changed engine counters.');
  requireValid(next.config.seed === previous.config.seed && next.config.width === previous.config.width &&
    next.config.height === previous.config.height, 'Rules changed world config.');
  for (const tile of next.tiles) {
    const before = previous.tiles[tile.id];
    requireValid(tile.terrain === before.terrain && tile.climate === before.climate &&
      tile.fertility === before.fertility, 'Rules changed base terrain.');
  }

  const roads = new Map(next.network.roads.map(road => [road.id, road]));
  const connecting = command.kind === 'road-connect';
  requireValid(roads.size === previous.network.roads.length + Number(connecting), 'Unexpected road count change.');
  for (const road of previous.network.roads) {
    const after = roads.get(road.id);
    const updating = command.kind === 'road-resource' && command.road === road.id;
    requireValid(after && after.from === road.from && after.to === road.to &&
      after.resource === (updating ? command.resource : road.resource), 'Unexpected road change.');
    roads.delete(road.id);
  }
  if (connecting) {
    const [road] = roads.values();
    requireValid(road && road.from === command.from && road.to === command.to &&
      road.resource === command.resource && road.lastSent === 0, 'Rules did not create the requested road.');
  }
}

export function validateEventsV2(value         , state         , tick        )                                      {
  plainArray(value, MAX_SIDE ** 2 * 11 + NETWORK_MAX_ROADS);
  const towns = new Set(state.settlements.map(town => town.id));
  const roads = new Map(state.network.roads.map(road => [road.id, road]));
  const baseEvents = [];
  for (const event of value) {
    record(event, ['kind', 'tick'], ['road', 'from', 'to', 'resource', 'amount', 'people', 'settlement', 'delta']);
    requireValid(event.tick === tick, 'Invalid event tick.');
    switch (event.kind) {
      case 'shipment': {
        record(event, ['kind', 'tick', 'road', 'from', 'to', 'resource', 'amount']);
        const road = typeof event.road === 'string' ? roads.get(event.road) : undefined;
        requireValid(road && event.from === road.from && event.to === road.to && event.resource === road.resource &&
          integer(event.amount, 0, road.capacity) && event.amount === road.lastSent, 'Invalid shipment event.');
        break;
      }
      case 'migration':
        record(event, ['kind', 'tick', 'from', 'to', 'people']);
        requireValid(id(event.from) && towns.has(event.from) && id(event.to) && towns.has(event.to) &&
          event.from !== event.to && integer(event.people, 1), 'Invalid migration event.');
        break;
      case 'network-goal':
        record(event, ['kind', 'tick', 'settlement']);
        requireValid(id(event.settlement) && towns.has(event.settlement) &&
          state.network.goal === 'achieved', 'Invalid network goal event.');
        break;
      default:
        baseEvents.push(event);
    }
  }
  validateEvents(baseEvents, {...state, rulesVersion: 1}, tick);
}
