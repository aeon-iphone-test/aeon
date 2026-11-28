// Explicit V3 <-> V2 adapters. V2 rules never see politics; V3 validates politics before any action.
// Versions are not interchangeable: a V2 state is never accepted as V3 and vice versa.
import {CHARTERS, MAX_CLAIMS} from '../../m4-contracts.mjs';
                                                              
                                                    
                                              
import {stateV2Problem} from '../v2/rules.mjs';
import {ACCORD_FOOD, COMPACT_TRUST, NEIGHBOR_NAME_MAX, TRUST_MAX, TRUST_MIN} from './balance.mjs';
import {initialPolitics, placeNeighbor} from './neighbor.mjs';

const PLACEABLE = ['plain', 'forest', 'hill'];
const isCount = (n         )              => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

// Projection: the V2 view of a V3 state (politics removed, rulesVersion 2).
export function projectV2(state         )          {
  const {politics: _politics, ...rest} = state;
  return Object.freeze({...rest, rulesVersion: 2         });
}

// Restoration: a V3 state from a V2 state plus politics. Callers must validate with politicsProblem.
export function restoreV3(state         , politics          )          {
  return Object.freeze({...state, rulesVersion: 3         , politics});
}

// Starts a V3 state from a valid V2 state: the neighbour is placed deterministically, with initial politics.
export function attachPolitics(state         )          {
  return restoreV3(state, initialPolitics(placeNeighbor(state.tiles, state.config.width, state.config.height)));
}

export function accordConditionsMet(p          )          {
  return p.claims.length >= 1 && p.compact === 'open' && p.trust >= COMPACT_TRUST && p.tradedFood >= ACCORD_FOOD;
}

// Fail-closed politics checks, plus the layered V2 state checks on the projection.
export function stateV3Problem(state         )                {
  if (state.rulesVersion !== 3) return 'Unsupported rules version.';
  const v2 = stateV2Problem(projectV2(state));
  if (v2) return v2;
  const p = state.politics;
  if (!p || typeof p !== 'object') return 'Missing politics.';
  const n = state.tiles.length;
  if (!isCount(p.neighborTile) || p.neighborTile >= n) return 'Neighbour tile out of range.';
  const nt = state.tiles[p.neighborTile];
  if (!PLACEABLE.includes(nt.terrain)) return 'Neighbour must stand on plain, forest or hill.';
  if (typeof p.neighborName !== 'string' || p.neighborName.trim().length === 0 || p.neighborName.length > NEIGHBOR_NAME_MAX) {
    return 'Neighbour name is invalid.';
  }
  if (!Number.isSafeInteger(p.trust) || p.trust < TRUST_MIN || p.trust > TRUST_MAX) return 'Trust out of range.';
  if (p.compact !== 'none' && p.compact !== 'open') return 'Unknown compact state.';
  if (!(CHARTERS                     ).includes(p.charter)) return 'Unknown charter.';
  if (!isCount(p.tradedFood)) return 'Traded food is malformed.';
  if (p.objective !== 'border-accord' && p.objective !== 'achieved') return 'Unknown objective.';
  if (!Array.isArray(p.claims) || p.claims.length > MAX_CLAIMS) return 'Too many claims.';
  // Knowledge spent on a compact leaves both the town stock and the aggregate, so stock can never exceed it.
  const knowledgeStock = state.settlements.reduce((sum, t) => sum + t.stock.knowledge, 0);
  const aggregate = state.civilizations.find(c => c.id === 'player')?.knowledge ?? 0;
  if (knowledgeStock > aggregate) return 'Town knowledge exceeds the civilization aggregate.';
  const towns = new Set(state.settlements.map(s => s.id));
  const tiles = new Set        (state.settlements.map(s => s.tile));
  const seen = new Set        ();
  for (const c of p.claims) {
    if (!towns.has(c.town) || !isCount(c.tile) || c.tile >= n) return 'Claim is malformed.';
    if (seen.has(c.tile)) return 'Duplicate claim tile.';
    seen.add(c.tile);
    const t       = state.tiles[c.tile];
    if (!PLACEABLE.includes(t.terrain)) return 'Claims need plain, forest or hill land.';
    if (t.owner !== null || tiles.has(c.tile)) return 'Claim conflicts with owned land or a town.';
    if (c.tile === p.neighborTile) return 'The neighbour marker cannot be claimed.';
  }
  if (p.objective === 'achieved' && !accordConditionsMet(p)) return 'Accord achieved without its conditions.';
  if (p.objective === 'border-accord' && accordConditionsMet(p)) return 'Accord conditions met but not achieved.';
  return null;
}

