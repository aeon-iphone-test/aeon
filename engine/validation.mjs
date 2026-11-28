import {RESOURCES} from '../contracts.mjs';
                                                                    

export const MAX_SIDE = 64;
export const MAX_TAIL = 256;
export const MAX_SAVE_BYTES = 1024 * 1024;
export const MAX_SEED = 0xffffffff;

export function requireValid(condition         , message        )                    {
  if (!condition) throw new TypeError(message);
}

export function integer(value         , min = 0, max = Number.MAX_SAFE_INTEGER)                  {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function oneOf(value         , values                    )          {
  return values.includes(value);
}

function label(value         , max        )                  {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0;
}

export function record(value         , keys                   , optional                    = [])                                           {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected an object.');
  const prototype = Object.getPrototypeOf(value);
  requireValid(prototype === Object.prototype || prototype === null, 'Expected a plain object.');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  requireValid(keys.every(key => Object.hasOwn(descriptors, key)), 'Missing required field.');
  for (const key of Reflect.ownKeys(descriptors)) {
    requireValid(typeof key === 'string' && (keys.includes(key) || optional.includes(key)), 'Unexpected field.');
    const descriptor = descriptors[key];
    requireValid(descriptor.enumerable && Object.hasOwn(descriptor, 'value'), 'Expected an enumerable data field.');
  }
}

export function array(value         , max        )                             {
  requireValid(Array.isArray(value) && value.length <= max, 'Invalid array length.');
  requireValid(Reflect.ownKeys(value).length === value.length + 1, 'Expected a dense array.');
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    requireValid(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'), 'Expected an array data element.');
  }
}

const priorities = ['food', 'growth', 'industry', 'knowledge'];
const terrains = ['water', 'plain', 'forest', 'hill', 'mountain'];
const climates = ['dry', 'temperate', 'cold'];
const eras = ['foundation', 'agrarian', 'industrial', 'information'];

export function validateCommand(value         )                           {
  record(value, ['kind'], ['tile', 'name', 'settlement', 'priority']);
  switch (value.kind) {
    case 'found':
      record(value, ['kind', 'tile', 'name']);
      requireValid(integer(value.tile, 0, MAX_SIDE ** 2 - 1) && label(value.name, 32), 'Invalid founding command.');
      return;
    case 'priority':
      record(value, ['kind', 'settlement', 'priority']);
      requireValid(label(value.settlement, 128) && oneOf(value.priority, priorities), 'Invalid priority command.');
      return;
    case 'advance':
      record(value, ['kind']);
      return;
    default:
      throw new TypeError('Unknown command.');
  }
}

export function validateState(value         )                             {
  record(value, ['contract', 'rulesVersion', 'config', 'revision', 'tick', 'tiles', 'settlements', 'civilizations', 'objective']);
  requireValid(value.contract === 1 && value.rulesVersion === 1, 'Unsupported state version.');
  requireValid(integer(value.revision) && integer(value.tick, 0, value.revision), 'Invalid state counters.');
  requireValid(oneOf(value.objective, ['early-town', 'achieved']), 'Invalid objective.');
  const {config, tiles, settlements, civilizations} = value;
  record(config, ['seed', 'width', 'height']);
  requireValid(integer(config.seed, 0, MAX_SEED) && integer(config.width, 1, MAX_SIDE) && integer(config.height, 1, MAX_SIDE), 'Invalid world config.');
  const {width, height} = config;
  const count = width * height;
  array(civilizations, MAX_SIDE ** 2);
  const owners = new Set        ();
  for (const civilization of civilizations) {
    record(civilization, ['id', 'name', 'era', 'knowledge', 'cohesion']);
    const {id, name, era, knowledge, cohesion} = civilization;
    requireValid(label(id, 128) && !owners.has(id) && label(name, 128) && oneOf(era, eras) &&
      integer(knowledge) && integer(cohesion), 'Invalid civilization.');
    owners.add(id);
  }
  array(tiles, count);
  requireValid(tiles.length === count, 'Tile count does not match world dimensions.');
  for (let id = 0; id < count; id++) {
    const tile = tiles[id];
    record(tile, ['id', 'x', 'y', 'terrain', 'climate', 'fertility', 'owner']);
    requireValid(tile.id === id && tile.x === id % width && tile.y === Math.floor(id / width) &&
      oneOf(tile.terrain, terrains) && oneOf(tile.climate, climates) && integer(tile.fertility, 0, 100) &&
      (tile.owner === null || (typeof tile.owner === 'string' && owners.has(tile.owner))), 'Invalid tile.');
  }
  array(settlements, count);
  const ids = new Set        ();
  const sites = new Set        ();
  for (const settlement of settlements) {
    record(settlement, ['id', 'tile', 'name', 'population', 'labor', 'housing', 'priority', 'stock']);
    const {id, tile, name, population, labor, housing, priority, stock} = settlement;
    requireValid(label(id, 128) && !ids.has(id) && integer(tile, 0, count - 1) && !sites.has(tile) &&
      label(name, 32) && integer(population) && integer(labor, 0, population) && integer(housing) &&
      oneOf(priority, priorities), 'Invalid settlement.');
    const site = (tiles                      )[tile];
    requireValid(site.terrain !== 'water' && site.owner !== null, 'Invalid settlement site.');
    record(stock, RESOURCES);
    requireValid(RESOURCES.every(resource => integer(stock[resource])), 'Invalid stock balance.');
    ids.add(id);
    sites.add(tile);
  }
}

export function validateEvents(value         , state           , tick        )                                        {
  array(value, MAX_SIDE ** 2 * (RESOURCES.length + 3));
  const settlements = new Set(state.settlements.map(settlement => settlement.id));
  for (const event of value) {
    record(event, ['kind', 'tick', 'settlement'], ['resource', 'delta']);
    requireValid(oneOf(event.kind, ['founded', 'priority', 'stock', 'shortage', 'objective']) &&
      event.tick === tick && typeof event.settlement === 'string' && settlements.has(event.settlement) &&
      (!Object.hasOwn(event, 'resource') || oneOf(event.resource, RESOURCES)) &&
      (!Object.hasOwn(event, 'delta') || integer(event.delta, Number.MIN_SAFE_INTEGER)), 'Invalid game event.');
  }
}
