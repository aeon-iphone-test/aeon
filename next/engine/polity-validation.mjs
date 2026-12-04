import {DEPTH_TILES} from './depth-geography.mjs';
import {validateRegionCommand} from './region-validation.mjs';
import {array, integer, MAX_SEED, record, requireValid} from './validation.mjs';
import {CLAIM_LIFETIME, MAX_AI_ACTIONS, TRUCE_DURATION_TURNS, TRUCE_RENEWAL_TRUST, POLITY_RULESET, POLITY_VERSION} from '../polity-contracts.mjs';
                                                                                                                                              
import {REGION_RULESET, REGION_VERSION} from '../region-contracts.mjs';

export const REALM_IDS = [1, 2, 3]         ;
const MAX_CLAIMS = 3;
const CLAIM_RANGE = 3;
const MAX_TRUCE = 64;
const motives = ['food-reserve', 'productive-land', 'haul-access', 'stability', 'keep-commitment', 'no-viable-action'];

function realmId(value         )                   {
  return value === 1 || value === 2 || value === 3;
}

function plainArray(value         , max        )                             {
  array(value, max);
  requireValid(Object.getPrototypeOf(value) === Array.prototype, 'Expected an ordinary array.');
}

export function political(command               )                              {
  return command.type === 'mark-claim' || command.type === 'offer-truce' || command.type === 'renew-truce' || command.type === 'withdraw-truce';
}

export function validatePolityCommand(value         )                                 {
  record(value, ['type'], ['tile', 'sponsor', 'realm', 'name', 'town', 'focus', 'from', 'to', 'good', 'route', 'band', 'priorities', 'cargo', 'funding', 'load', 'relay', 'toolDispatch', 'harvestTown', 'turn', 'enabled', 'backer']);
  switch (value.type) {
    case 'mark-claim':
      record(value, ['type', 'tile']);
      requireValid(integer(value.tile, 0, DEPTH_TILES - 1), 'Invalid claim tile.');
      return;
    case 'offer-truce':
    case 'renew-truce':
    case 'withdraw-truce':
      record(value, ['type', 'realm']);
      requireValid(realmId(value.realm), 'Invalid diplomatic target.');
      return;
    default:
      validateRegionCommand(value);
  }
}

export function validateProposals(value         )                                       {
  plainArray(value, MAX_AI_ACTIONS);
  for (const proposal of value) {
    record(proposal, ['command', 'motive']);
    validatePolityCommand(proposal.command);
    requireValid(proposal.command.type !== 'advance' && motives.some(motive => motive === proposal.motive),
      'Invalid rival proposal or motive.');
  }
}

export function validateRelations(value         , turn        )                                       {
  plainArray(value, 3);
  const pairs = new Set        ();
  requireValid(value.length === 3, 'Expected three diplomatic pairs.');
  for (const relation of value) {
    record(relation, ['a', 'b', 'trust', 'stance', 'until']);
    const {a, b, trust, stance, until} = relation;
    requireValid(realmId(a) && realmId(b) && a < b && !pairs.has(a * 4 + b) && integer(trust, -100, 100) &&
      integer(until) && (stance === 'truce' ? until > turn && until - turn <= MAX_TRUCE :
        (stance === 'uncommitted' || stance === 'rivalry') && until <= turn), 'Invalid relation or expiry.');
    pairs.add(a * 4 + b);
  }
}

function nearby(state             , tile        , realm         )          {
  const {tiles} = state.realms[0].state.base.world;
  const target = tiles[tile];
  return state.realms[realm - 1].state.base.towns.some(town => {
    const site = tiles[town.tile];
    return Math.max(Math.abs(target.x - site.x),Math.abs(target.y - site.y)) <= CLAIM_RANGE;
  });
}

function activePartners(state             , realm         )            {
  return state.relations.flatMap(relation => {
    if (relation.stance !== 'truce' || relation.until <= state.turn) return [];
    if (relation.a === realm) return [relation.b];
    if (relation.b === realm) return [relation.a];
    return [];
  });
}

/** Public map reason only when the exact same native claim is currently refused by a treaty. */
export function treatyClaimBlock(state            ,realm        ,tile       ){
  if(!state.realms[0]?.state.base.world.tiles[tile]||
      conflict(state,realm,{type:'mark-claim',tile})!=='An active truce prevents this claim.')return null;
  return Object.freeze(activePartners(state,realm).filter(partner=>nearby(state,tile,partner)).map(partner=>{
    const pair=state.relations.find(r=>(r.a===realm&&r.b===partner)||(r.b===realm&&r.a===partner)) ;
    return Object.freeze({realm:partner,name:state.realms[partner-1].name,until:pair.until});
  }));
}

export function conflict(state             , realm         , command               )                     {
  if (command.type==='found-expedition'&&(!state.claims.some(c=>c.realm===realm&&c.tile===command.tile)))
    return 'You must hold this expedition claim.';
  if (command.type === 'found' || command.type==='found-expedition' || command.type === 'mark-claim') {
    const tile = state.realms[0].state.base.world.tiles[command.tile];
    if (tile.terrain === 'water') return 'Choose land.';
    if (state.realms.some(other => other.id !== realm && other.state.base.towns.some(town => town.tile === command.tile)))
      return 'A foreign settlement occupies that tile.';
    const existing = state.claims.find(claim => claim.tile === command.tile);
    if (existing && existing.realm !== realm) return 'A foreign claim reserves that tile.';
    if (command.type === 'mark-claim') {
      if (existing) return 'That tile is already claimed.';
      if (state.claims.filter(claim => claim.realm === realm).length >= MAX_CLAIMS) return 'Claim limit reached.';
      if (!nearby(state, command.tile, realm)) return 'Claim within three tiles of a settlement.';
      if (activePartners(state, realm).some(partner => nearby(state, command.tile, partner)))
        return 'An active truce prevents this claim.';
    }
  }
  if (command.type === 'offer-truce' || command.type === 'renew-truce' || command.type === 'withdraw-truce') {
    if (command.realm === realm) return 'Choose another realm.';
    const active = activePartners(state, realm).includes(command.realm);
    if (command.type === 'offer-truce' && active) return 'A truce is already active.';
    if (command.type === 'renew-truce') {
      const pair=state.relations.find(r=>(r.a===realm&&r.b===command.realm)||(r.b===realm&&r.a===command.realm));
      if(!active||pair?.until!==state.turn+1||pair.trust<TRUCE_RENEWAL_TRUST)return 'Only a trusted truce expiring before the next settlement can be renewed.';
    }
    if (command.type === 'withdraw-truce' && !active) return 'There is no active truce to withdraw.';
  }
}

function validateClaims(value         , state             , occupied                              )                                    {
  plainArray(value, REALM_IDS.length * MAX_CLAIMS);
  const sites = new Set        ();
  const counts = [0, 0, 0, 0];
  for (const claim of value) {
    record(claim, ['tile', 'realm', 'established']);
    const {tile, realm, established} = claim;
    requireValid(integer(tile, 0, DEPTH_TILES - 1) && realmId(realm) && integer(established, 0, state.turn) &&
      !sites.has(tile) && ++counts[realm] <= MAX_CLAIMS &&
      state.realms[0].state.base.world.tiles[tile].terrain !== 'water' &&
      !occupied.has(tile) && state.turn - established < CLAIM_LIFETIME && nearby(state, tile, realm), 'Invalid or conflicting claim.');
    sites.add(tile);
  }
}

function validateDecisions(value         , turn        )                                             {
  plainArray(value, 2 * MAX_AI_ACTIONS);
  const counts = [0, 0, 0, 0];
  let lastRealm = 2;
  for (const decision of value) {
    record(decision, ['realm', 'turn', 'motive', 'accepted']);
    const {realm, motive, accepted} = decision;
    requireValid((realm === 2 || realm === 3) && realm >= lastRealm && ++counts[realm] <= MAX_AI_ACTIONS &&
      turn > 0 && decision.turn === turn && motives.some(item => item === motive) &&
      typeof accepted === 'boolean', 'Invalid rival decision.');
    lastRealm = realm;
  }
}

/** Region ports/codecs validate their own state. Here we check shared invariants. */
export function validateShared(state             )       {
  requireValid(state.version === POLITY_VERSION && state.ruleset === POLITY_RULESET &&
    integer(state.seed, 0, MAX_SEED) && integer(state.turn), 'Invalid polity version, seed or clock.');
  plainArray(state.realms, REALM_IDS.length);
  requireValid(state.realms.length === REALM_IDS.length, 'Expected exactly three realms.');
  const occupied = new Map                 ();
  for (const [index, realm] of state.realms.entries()) {
    record(realm, ['id', 'name', 'state']);
    requireValid(realm.id === REALM_IDS[index] && typeof realm.name === 'string' &&
      realm.name.trim().length > 0 && realm.name.length <= 40, 'Invalid realm identity.');
    const {base} = realm.state;
    requireValid(realm.state.version === REGION_VERSION && realm.state.ruleset === REGION_RULESET &&
      base.world.seed === state.seed && base.turn === state.turn, 'Realm ancestry or clock diverged.');
    for (const town of base.towns) {
      requireValid(!occupied.has(town.tile), 'Two realms occupy the same tile.');
      occupied.set(town.tile, realm.id);
    }
  }
  validateClaims(state.claims, state, occupied);
  validateRelations(state.relations, state.turn);
  validateDecisions(state.decisions, state.turn);
}

export function validateResolution(before             , after             , realm         , command                  )       {
  const marking = command.type === 'mark-claim';
  requireValid(after.claims.length === before.claims.length + Number(marking) &&
    before.claims.every(old => after.claims.some(item => item.tile === old.tile &&
      item.realm === old.realm && item.established === old.established)), 'Hook changed existing claims.');
  if (marking) {
    requireValid(after.claims.some(item => item.tile === command.tile && item.realm === realm &&
      item.established === before.turn), 'Hook did not establish the requested claim.');
  }
  const target = marking ? undefined : command.realm;
  for (const old of before.relations) {
    const next = after.relations.find(item => item.a === old.a && item.b === old.b) ;
    const pair = (old.a === realm && old.b === target) || (old.b === realm && old.a === target);
    if (pair) {
      requireValid(command.type === 'renew-truce' ? next.stance === 'truce' && next.trust===old.trust && next.until===before.turn+TRUCE_DURATION_TURNS : command.type === 'offer-truce' ? next.stance === 'truce' : next.stance !== 'truce' &&
        (next.trust < old.trust || (old.trust === -100 && next.trust === old.trust)), 'Hook did not resolve the requested truce.');
    } else if (marking && (old.a === realm || old.b === realm)) {
      requireValid(next.trust <= old.trust && (next.stance === 'truce') === (old.stance === 'truce') &&
        (next.stance !== 'truce' || next.until === old.until), 'Claim improperly changed diplomacy.');
    } else {
      requireValid(next.stance === old.stance && next.trust === old.trust && next.until === old.until,
        'Hook changed an unrelated relation.');
    }
  }
}

export function validateTurnRelations(before                     , after                     , turn        )       {
  for (const next of after) {
    const old = before.find(item => item.a === next.a && item.b === next.b) ;
    const active = old.stance === 'truce' && old.until > turn;
    requireValid((next.stance === 'truce') === active && (!active || next.until === old.until),
      'Season hook changed an unexpired commitment or created a truce.');
  }
}
