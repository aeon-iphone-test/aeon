                                           
import {NETWORK_MAX_DISTANCE, NETWORK_MAX_ROADS} from '../m3-contracts.mjs';
                                                            
import {CHARTERS, MAX_CLAIMS, NEAR_BORDER} from '../m4-contracts.mjs';
                                                                     
import {integer, MAX_SIDE, record, requireValid} from './validation.mjs';
import {legalAction, plainArray, validateCommandV2, validateEventsV2, validateStateV2, validateTransition} from './v2-validation.mjs';

const stateKeys = ['contract', 'rulesVersion', 'config', 'revision', 'tick', 'tiles', 'settlements', 'civilizations', 'objective', 'network', 'politics'];
const maxTile = MAX_SIDE ** 2 - 1;
const compactTrust = 3;

export function projectV2({politics: _politics, ...state}         )          {
  return {...state, rulesVersion: 2};
}

export function claimTerrain(tile      )          {
  return tile.terrain === 'plain' || tile.terrain === 'forest' || tile.terrain === 'hill';
}

function distance(a      , b      )         {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function charter(value         )          {
  return CHARTERS.some(option => option === value);
}

function townId(value         )                  {
  return typeof value === 'string' && value.length <= 128 && value.trim().length > 0;
}

export function validateCommandV3(value         )                             {
  record(value, ['kind'], ['charter', 'town', 'tile', 'from', 'to', 'resource', 'road', 'name', 'settlement', 'priority']);
  switch (value.kind) {
    case 'charter':
      record(value, ['kind', 'charter']);
      requireValid(charter(value.charter), 'Unknown charter.');
      return;
    case 'claim-border':
      record(value, ['kind', 'town', 'tile']);
      requireValid(townId(value.town) && integer(value.tile, 0, maxTile), 'Invalid claim command.');
      return;
    case 'aid':
    case 'compact':
    case 'trade-food':
      record(value, ['kind', 'town']);
      requireValid(townId(value.town), 'Invalid diplomacy command.');
      return;
    default:
      validateCommandV2(value);
  }
}

export function validateStateV3(value         )                           {
  record(value, stateKeys);
  requireValid(value.rulesVersion === 3, 'Unsupported state rules version.');
  const state = value                      ;
  validateStateV2(projectV2(state));
  const {politics} = state;
  record(politics, ['neighborTile', 'neighborName', 'trust', 'compact', 'charter', 'claims', 'tradedFood', 'objective']);
  const {neighborTile, neighborName, charter: selected, trust, compact, claims, tradedFood, objective} = politics;
  requireValid(integer(neighborTile, 0, state.tiles.length - 1) && typeof neighborName === 'string' &&
    neighborName.length <= 128 && neighborName.trim(), 'Invalid neighbor.');
  const marker = state.tiles[neighborTile];
  requireValid(marker.owner === null && (claimTerrain(marker) ||
    (!state.tiles.some(claimTerrain) && marker.id === (state.tiles.find(tile => tile.terrain !== 'water')?.id ?? 0))),
    'Invalid neighbor terrain or ownership.');
  requireValid(charter(selected) && integer(trust, 0, 6) &&
    (compact === 'none' || (compact === 'open' && trust >= compactTrust)), 'Invalid politics status.');
  requireValid(integer(tradedFood) && tradedFood % 2 === 0 &&
    (objective === 'border-accord' || objective === 'achieved'), 'Invalid accord progress.');
  plainArray(claims, MAX_CLAIMS);
  const towns = new Map(state.settlements.map(town => [town.id, town]));
  const occupied = new Set(state.settlements.map(town => town.tile));
  requireValid(!occupied.has(neighborTile), 'Neighbor overlaps a town.');
  const seen = new Set        ();
  for (const claim of claims) {
    record(claim, ['town', 'tile']);
    const {town, tile} = claim;
    requireValid(townId(town) && integer(tile, 0, state.tiles.length - 1) && tile !== neighborTile &&
      !seen.has(tile) && !occupied.has(tile), 'Invalid or duplicate claim site.');
    const source = towns.get(town);
    const site = state.tiles[tile];
    requireValid(source && claimTerrain(site) && site.owner !== 'player', 'Invalid claim town or terrain.');
    const range = distance(site, state.tiles[source.tile]);
    requireValid(range === 2 || range === 3, 'Claim outside town range.');
    seen.add(tile);
  }
  requireValid(objective !== 'achieved' || (seen.size > 0 && tradedFood >= 4), 'Invalid achieved accord.');
}

function sharedCommand(command           )                       {
  switch (command.kind) {
    case 'charter':
    case 'claim-border':
    case 'aid':
    case 'compact':
    case 'trade-food':
      return false;
    default:
      return true;
  }
}

export function legalActionV3(state         , command           )          {
  const politics = state.politics;
  const {neighborTile, claims, trust, compact} = politics;
  if (sharedCommand(command)) {
    if (command.kind === 'found' && (command.tile === neighborTile || claims.some(claim => claim.tile === command.tile))) return false;
    return legalAction(projectV2(state), command);
  }
  if (command.kind === 'charter') return command.charter !== politics.charter;
  const town = state.settlements.find(candidate => candidate.id === command.town);
  if (!town) return false;
  const home = state.tiles[town.tile];
  const neighbor = state.tiles[neighborTile];
  if (command.kind === 'claim-border') {
    const site = state.tiles[command.tile];
    if (!site || site.id === neighborTile || !claimTerrain(site) || site.owner === 'player' ||
        state.settlements.some(town => town.tile === site.id) || claims.length >= MAX_CLAIMS || claims.some(claim => claim.tile === site.id)) return false;
    const range = distance(home, site);
    return (range === 2 || range === 3) && (trust > 0 || distance(site, neighbor) > NEAR_BORDER);
  }
  if (distance(home, neighbor) > NETWORK_MAX_DISTANCE) return false;
  switch (command.kind) {
    case 'aid': return trust < 6;
    case 'compact': return compact === 'none' && trust >= compactTrust;
    case 'trade-food': return compact === 'open' && integer(politics.tradedFood + 2);
  }
}

export function validateTransitionV3(previous         , next         , command           )       {
  const shared = sharedCommand(command);
  // For a politics action the inherited world may change stocks, but the route topology cannot change.
  validateTransition(projectV2(previous), projectV2(next), shared ? command : {kind: 'advance'});
  if (!shared) {
    const townSites = new Map(next.settlements.map(town => [town.id, town.tile]));
    requireValid(next.tiles.every(tile => tile.owner === previous.tiles[tile.id].owner) &&
      townSites.size === previous.settlements.length &&
      previous.settlements.every(town => townSites.get(town.id) === town.tile),
      'Politics actions cannot change V2 territory or town sites.');
  }
  const before = previous.politics;
  const after = next.politics;
  requireValid(after.neighborTile === before.neighborTile && after.neighborName === before.neighborName, 'Rules changed the neighbor.');
  let expectedTrust = before.trust;
  if (command.kind === 'aid') expectedTrust++;
  if (command.kind === 'claim-border' &&
      distance(previous.tiles[command.tile], previous.tiles[before.neighborTile]) <= NEAR_BORDER) expectedTrust--;
  const expectedCompact = command.kind === 'compact' ? 'open' : expectedTrust < compactTrust ? 'none' : before.compact;
  requireValid(after.trust === expectedTrust && after.compact === expectedCompact &&
    after.charter === (command.kind === 'charter' ? command.charter : before.charter) &&
    after.tradedFood === before.tradedFood + (command.kind === 'trade-food' ? 2 : 0), 'Invalid politics transition.');
  requireValid(after.claims.length === before.claims.length + Number(command.kind === 'claim-border') &&
    before.claims.every(old => after.claims.some(claim => claim.tile === old.tile && claim.town === old.town)) &&
    (command.kind !== 'claim-border' || after.claims.some(claim => claim.tile === command.tile && claim.town === command.town)),
    'Invalid claim transition.');
  const meetsAccord = after.claims.length > 0 && after.compact === 'open' && after.trust >= compactTrust && after.tradedFood >= 4;
  requireValid(after.objective === (before.objective === 'achieved' || meetsAccord ? 'achieved' : 'border-accord'),
    'Invalid accord transition.');
}

export function validateEventsV3(value         , state         , tick        , command           )                                      {
  plainArray(value, MAX_SIDE ** 2 * 11 + NETWORK_MAX_ROADS + MAX_CLAIMS + 4);
  const towns = new Set(state.settlements.map(town => town.id));
  const inherited = [];
  for (const event of value) {
    record(event, ['kind', 'tick'], ['charter', 'town', 'tile', 'trust', 'action', 'road', 'from', 'to', 'resource', 'amount', 'people', 'settlement', 'delta']);
    requireValid(event.tick === tick, 'Invalid event tick.');
    switch (event.kind) {
      case 'charter-changed':
        record(event, ['kind', 'tick', 'charter']);
        requireValid(command.kind === 'charter' && event.charter === state.politics.charter, 'Invalid charter event.');
        break;
      case 'border-claimed':
        record(event, ['kind', 'tick', 'town', 'tile']);
        requireValid(command.kind === 'claim-border' && event.town === command.town && event.tile === command.tile, 'Invalid claim event.');
        break;
      case 'relation':
        record(event, ['kind', 'tick', 'town', 'trust', 'action']);
        requireValid('town' in command && event.town === command.town && event.trust === state.politics.trust &&
          ((command.kind === 'aid' && event.action === 'aid') || (command.kind === 'compact' && event.action === 'compact') ||
           (command.kind === 'trade-food' && event.action === 'trade') ||
           (command.kind === 'claim-border' && event.action === 'tension')), 'Invalid relation event.');
        break;
      case 'accord-achieved':
        record(event, ['kind', 'tick', 'town']);
        requireValid(townId(event.town) && towns.has(event.town) && state.politics.objective === 'achieved', 'Invalid accord event.');
        break;
      default:
        inherited.push(event);
    }
  }
  validateEventsV2(inherited, projectV2(state), tick);
}
