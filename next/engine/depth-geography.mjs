                                                                                               
import {integer, MAX_SEED, requireValid} from './validation.mjs';

export const DEPTH_WIDTH = 64;
export const DEPTH_HEIGHT = 40;
export const DEPTH_TILES = DEPTH_WIDTH * DEPTH_HEIGHT;
const CACHE_LIMIT = 512;
const caches = new WeakMap                                           ();
const generatedWorlds=new WeakSet       ();
// Only immutable, engine-generated identities go in this set. Loading JSON never admits its raw objects.
export function isGeneratedDepthWorld(value        )               {
 return !!value&&typeof value==='object'&&generatedWorlds.has(value         );
}

function sample(seed        , x        , y        , salt        )         {
  let hash = seed ^ Math.imul(x + salt, 0x9e3779b1) ^ Math.imul(y - salt, 0x85ebca77);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return ((hash ^ (hash >>> 16)) >>> 0) % 101;
}

function field(seed        , x        , y        , scale        , salt        )         {
  const col = Math.floor(x / scale);
  const row = Math.floor(y / scale);
  const dx = x % scale;
  const dy = y % scale;
  const upper = sample(seed, col, row, salt) * (scale - dx) + sample(seed, col + 1, row, salt) * dx;
  const lower = sample(seed, col, row + 1, salt) * (scale - dx) + sample(seed, col + 1, row + 1, salt) * dx;
  return Math.floor((upper * (scale - dy) + lower * dy) / (scale * scale));
}

/** Shared center of the existing seeded stream corridor. World/save geometry is unchanged. */
export function depthStreamCenterX(seed        , row        )         {
  return 13 + Math.floor(field(seed, 17, row, 9, 193) / 3);
}

const clamp = (value        ) => Math.max(0, Math.min(100, value));

function adjacent(id        , width        , height        )           {
  const neighbors           = [];
  if (id >= width) neighbors.push(id - width);
  if (id % width > 0) neighbors.push(id - 1);
  if (id % width < width - 1) neighbors.push(id + 1);
  if (id < width * (height - 1)) neighbors.push(id + width);
  return neighbors;
}

export function generateDepthWorld(seed        )        {
  requireValid(integer(seed, 0, MAX_SEED), 'Expected a uint32 world seed.');
  const width = DEPTH_WIDTH;
  const height = DEPTH_HEIGHT;
  const fields = Array.from({length: DEPTH_TILES}, (_, id) => {
    const x = id % width;
    const y = Math.floor(id / width);
    const relief = field(seed, x, y, 12, 31);
    const detail = field(seed, x, y, 4, 67);
    const moisture = field(seed, x, y, 10, 113);
    const coast = Math.min(x, width - 1 - x);
    const elevation = clamp(Math.floor((relief * 3 + detail) / 4) + Math.min(coast, 12) - 9);
    const terrain          = (coast < 7 && elevation + coast * 4 < 54) || elevation < 22
      ? 'water' : elevation >= 72 ? 'mountain' : elevation >= 56 ? 'hill' :
        moisture >= 49 ? 'forest' : 'plain';
    // Latitude sets broad bands. Regional noise and elevation shift their boundaries.
    const warmth = y * 2 + Math.floor((field(seed, x, y, 16, 151) - 50) / 4) - Math.floor(elevation / 18);
    const climate = warmth < 24 ? 'cold' : warmth >= 51 ? 'dry' : 'temperate';
    const streamX = depthStreamCenterX(seed, y);
    const stream = Math.abs(x - streamX) <= 1 && terrain !== 'mountain';
    const vein = field(seed, x, y, 6, 239);
    return {id, x, y, terrain, elevation, climate, moisture, stream, vein};
  });
  const tiles = fields.map(({moisture, stream, vein, ...tile})       => {
    const waterAccess = tile.terrain === 'water' || stream ||
      adjacent(tile.id, width, height).some(id => fields[id].terrain === 'water' || fields[id].stream);
    const fertility = tile.terrain === 'water' ? 0 : clamp(49 + Math.floor(moisture / 3) +
      (waterAccess ? 16 : 0) - Math.floor(tile.elevation / 3) - (tile.climate === 'dry' ? 9 : 0));
    const orePotential = tile.terrain === 'water' ? 0 : clamp(Math.floor((vein + tile.elevation * 2) / 2) - 43);
    return Object.freeze({...tile, waterAccess, fertility, orePotential});
  });
  const world = Object.freeze({seed: seed >>> 0, width, height, tiles: Object.freeze(tiles)});
  generatedWorlds.add(world);
  caches.set(world, new Map());
  return world;
}

                                        

function earlier(a       , b       )          {
  return a.cost < b.cost || (a.cost === b.cost && a.id < b.id);
}

class Frontier {
                   entries          = [];

  push(visit       )       {
    const entries = this.entries;
    let index = entries.length;
    entries.push(visit);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!earlier(visit, entries[parent])) break;
      entries[index] = entries[parent];
      index = parent;
    }
    entries[index] = visit;
  }

  pop()                    {
    const entries = this.entries;
    const first = entries[0];
    const last = entries.pop();
    if (!last || entries.length === 0) return first;
    let index = 0;
    while (2 * index + 1 < entries.length) {
      let child = 2 * index + 1;
      if (child + 1 < entries.length && earlier(entries[child + 1], entries[child])) child++;
      if (!earlier(entries[child], last)) break;
      entries[index] = entries[child];
      index = child;
    }
    entries[index] = last;
    return first;
  }
}

const movement                          = {water: 0, plain: 1, forest: 2, hill: 3, mountain: 5};

function findRoute(world       , from        , to        )                        {
  const size = world.width * world.height;
  const costs = new Int32Array(size).fill(-1);
  const parents = new Int32Array(size).fill(-1);
  const frontier = new Frontier();
  costs[from] = 0;
  frontier.push({id: from, cost: 0});
  for (let current = frontier.pop(); current; current = frontier.pop()) {
    if (costs[current.id] !== current.cost) continue;
    if (current.id === to) {
      const path           = [];
      for (let id = to; id !== -1; id = parents[id]) path.push(id);
      const capacity = Math.max(1, 8 - Math.floor((current.cost - 1) / 6));
      return Object.freeze({path: Object.freeze(path.reverse()), cost: current.cost, capacity});
    }
    for (const id of adjacent(current.id, world.width, world.height)) {
      const weight = movement[world.tiles[id]?.terrain];
      if (!weight) continue;
      const cost = current.cost + weight;
      if (costs[id] !== -1 && costs[id] <= cost) continue;
      costs[id] = cost;
      parents[id] = current.id;
      frontier.push({id, cost});
    }
  }
}

function route(world       , from        , to        )                        {
  if (!integer(world.width, 1, DEPTH_WIDTH) || !integer(world.height, 1, DEPTH_HEIGHT) ||
      world.tiles.length !== world.width * world.height ||
      !integer(from, 0, world.tiles.length - 1) || !integer(to, 0, world.tiles.length - 1) ||
      from === to || !movement[world.tiles[from]?.terrain] || !movement[world.tiles[to]?.terrain]) return undefined;
  const cache = caches.get(world);
  const key = from * DEPTH_TILES + to;
  if (cache?.has(key)) return cache.get(key);
  const plan = findRoute(world, from, to);
  if (cache) {
    if (cache.size === CACHE_LIMIT) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(key, plan);
  }
  return plan;
}

export const depthGeography            = Object.freeze({
  season(turn        )         {
    requireValid(integer(turn), 'Invalid season turn.');
    return (turn % 4)          ;
  },
  tile(world       , id        )                   {
    return integer(id, 0, world.tiles.length - 1) ? world.tiles[id] : undefined;
  },
  route,
});
