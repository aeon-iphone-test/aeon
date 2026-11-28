// Deterministic neighbour placement and the initial politics record. Reference implementation for the
// engine lane (EngineV3 placement). Pure: integer arithmetic only, no randomness.
                                                       
                                                     
import {INITIAL_TRUST, NEIGHBOR_NAME} from './balance.mjs';

const ELIGIBLE                     = Object.freeze(['plain', 'forest', 'hill']);

// Closest eligible tile to the map centre by doubled-coordinate squared distance; ties go to the lowest id.
// Fallback: the first non-water tile, or tile 0 on an all-water map.
export function placeNeighbor(tiles                 , width        , height        )         {
  let best = -1;
  let bestDistance = Infinity;
  for (const t of tiles) {
    if (!ELIGIBLE.includes(t.terrain)) continue;
    const dx = 2 * t.x - (width - 1);
    const dy = 2 * t.y - (height - 1);
    const d = dx * dx + dy * dy;
    if (d < bestDistance) {
      best = t.id;
      bestDistance = d;
    }
  }
  if (best >= 0) return best;
  const land = tiles.find(t => t.terrain !== 'water');
  return land ? land.id : 0;
}

export function initialPolitics(neighborTile        )           {
  return Object.freeze({
    neighborTile,
    neighborName: NEIGHBOR_NAME,
    trust: INITIAL_TRUST,
    compact: 'none'         ,
    charter: 'council'         ,
    claims: Object.freeze([]),
    tradedFood: 0,
    objective: 'border-accord'         ,
  });
}
