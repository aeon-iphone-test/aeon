// RulesV3: The Border Accord. Politics commands are handled here; founding is guarded against the
// neighbour and outposts, and every other command and the season are delegated to RulesV2 on a projected
// state, then restored with politics unchanged. One result per call; the engine owns revision and tick.
                                                       
import {CHARTERS, MAX_CLAIMS} from '../../m4-contracts.mjs';
                                                                                                      
                                                      
import {STORAGE_CAP} from '../v2/balance.mjs';
import {rulesV2} from '../v2/rules.mjs';
import {foodDemand, seasonForTick, PLAYER_ID} from '../economy.mjs';
import {
  AID_FOOD,
  CLAIM_WOOD,
  COMPACT_KNOWLEDGE,
  COMPACT_RANGE,
  COMPACT_TRUST,
  OUTPOST_MAX_RANGE,
  OUTPOST_MIN_RANGE,
  TRADE_FOOD,
  TRADE_ORE,
  TRUST_MAX,
  TRUST_MIN,
} from './balance.mjs';
import {accordConditionsMet, projectV2, restoreV3, stateV3Problem} from './adapter.mjs';

                                                 
const PLACEABLE                    = ['plain', 'forest', 'hill'];

const illegal = (message        )            => ({ok: false, code: 'illegal-action', message});
const invalidCommand = (message        )            => ({ok: false, code: 'invalid-command', message});
const invalidState = (message        )            => ({ok: false, code: 'invalid-state', message});
const isCount = (n         )              => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

const manhattan = (a      , b      ) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const chebyshev = (a      , b      ) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function commandProblem(command         )                {
  if (typeof command !== 'object' || command === null) return 'Command must be an object.';
  const c = command                           ;
  switch (c.kind) {
    case 'charter':
      return (CHARTERS                      ).includes(c.charter) ? null : 'Unknown charter.';
    case 'claim-border':
      return typeof c.town === 'string' && isCount(c.tile) ? null : 'Outpost needs a town and a tile.';
    case 'aid':
    case 'compact':
    case 'trade-food':
      return typeof c.town === 'string' ? null : 'This action needs a town.';
    default:
      return null; // V2 commands are validated by RulesV2.
  }
}

const withSettlement = (state         , id        , next            )          =>
  Object.freeze({...state, settlements: Object.freeze(state.settlements.map(s => s.id === id ? next : s))})           ;

// Objective is checked after every politics action, so a completed accord is never left waiting for a season.
// The accord event names the town whose action completed it.
const withPolitics = (state         , politics          , events                    , town        )            => {
  const achieved = politics.objective === 'border-accord' && accordConditionsMet(politics);
  const finalPolitics           = achieved ? Object.freeze({...politics, objective: 'achieved'         }) : politics;
  const extra            = achieved ? [{kind: 'accord-achieved', tick: state.tick, town}] : [];
  return {
    ok: true,
    state: Object.freeze({...state, politics: finalPolitics}),
    events: Object.freeze([...events, ...extra]),
  };
};

function requireTown(state         , id        )                         {
  const town = state.settlements.find(s => s.id === id);
  return town ?? illegal('Choose an existing town.');
}

const isOutcome = (x         )                 => typeof x === 'object' && x !== null && 'ok' in x && (x                 ).ok === false;

function inNeighborRange(state         , town            )          {
  return manhattan(state.tiles[town.tile], state.tiles[state.politics.neighborTile]) <= COMPACT_RANGE;
}

function reserveFor(state         , town            )         {
  return foodDemand(town.population, state.tiles[town.tile].climate, seasonForTick(state.tick + 1));
}

function charter(state         , c                                       )            {
  if (state.politics.charter === c.charter) return illegal('The charter is already set to that.');
  return withPolitics(state, {...state.politics, charter: c.charter}, [
    {kind: 'charter-changed', tick: state.tick, charter: c.charter},
  ], '');
}

function claimBorder(state         , c                                            )            {
  const town = requireTown(state, c.town);
  if (isOutcome(town)) return town;
  const tile = state.tiles[c.tile];
  const p = state.politics;
  if (!tile) return illegal('Choose a tile on the map.');
  if (c.tile === p.neighborTile) return illegal('The neighbour marker cannot be claimed.');
  if (!PLACEABLE.includes(tile.terrain)) return illegal('Outposts need plain, forest or hill land.');
  if (tile.owner !== null || state.settlements.some(s => s.tile === c.tile)) return illegal('That tile is already held.');
  if (p.claims.some(k => k.tile === c.tile)) return illegal('That outpost already exists.');
  if (p.claims.length >= MAX_CLAIMS) return illegal('All outpost claims are in use.');
  const range = manhattan(state.tiles[town.tile], tile);
  if (range < OUTPOST_MIN_RANGE || range > OUTPOST_MAX_RANGE) return illegal('Outposts stand 2 or 3 steps from their town.');
  const cost = CLAIM_WOOD[p.charter];
  if (town.stock.wood < cost) return illegal(`An outpost needs ${cost} wood at this town.`);
  const near = manhattan(tile, state.tiles[p.neighborTile]) <= OUTPOST_MAX_RANGE;
  if (near && p.trust === TRUST_MIN) return illegal('Trust is already zero; an outpost this close is refused.');
  const trust = near ? p.trust - 1 : p.trust;
  const compactState = near && trust < COMPACT_TRUST ? 'none'          : p.compact;
  const next = withSettlement(state, town.id, Object.freeze({...town, stock: Object.freeze({...town.stock, wood: town.stock.wood - cost})}));
  const events            = [{kind: 'border-claimed', tick: state.tick, tile: c.tile, town: town.id}];
  if (near) events.push({kind: 'relation', tick: state.tick, town: town.id, trust, action: 'tension'});
  return withPolitics(next, {...p, trust, compact: compactState, claims: Object.freeze([...p.claims, {town: town.id, tile: c.tile}])}, events, town.id);
}

function aid(state         , c                                   )            {
  const town = requireTown(state, c.town);
  if (isOutcome(town)) return town;
  const p = state.politics;
  if (p.trust >= TRUST_MAX) return illegal('Trust is already at its maximum.');
  if (!inNeighborRange(state, town)) return illegal('This town is too far from the neighbour to send aid.');
  const cost = AID_FOOD[p.charter];
  if (town.stock.food - cost < reserveFor(state, town)) return illegal(`Aid of ${cost} food would break the local reserve.`);
  const next = withSettlement(state, town.id, Object.freeze({...town, stock: Object.freeze({...town.stock, food: town.stock.food - cost})}));
  const trust = p.trust + 1;
  return withPolitics(next, {...p, trust}, [{kind: 'relation', tick: state.tick, town: town.id, trust, action: 'aid'}], town.id);
}

function compact(state         , c                                       )            {
  const town = requireTown(state, c.town);
  if (isOutcome(town)) return town;
  const p = state.politics;
  if (p.compact === 'open') return illegal('The compact is already open.');
  if (p.trust < COMPACT_TRUST) return illegal(`A compact needs trust of at least ${COMPACT_TRUST}.`);
  if (!inNeighborRange(state, town)) return illegal('This town is too far from the neighbour for a compact.');
  const civ = state.civilizations.find(x => x.id === PLAYER_ID);
  if (town.stock.knowledge < COMPACT_KNOWLEDGE || !civ || civ.knowledge < COMPACT_KNOWLEDGE) {
    return illegal(`A compact costs ${COMPACT_KNOWLEDGE} knowledge at the town.`);
  }
  const next = withSettlement(state, town.id, Object.freeze({
    ...town, stock: Object.freeze({...town.stock, knowledge: town.stock.knowledge - COMPACT_KNOWLEDGE}),
  }));
  const civilizations = next.civilizations.map(x => x.id === PLAYER_ID
    ? Object.freeze({...x, knowledge: x.knowledge - COMPACT_KNOWLEDGE}) : x);
  const withCiv = Object.freeze({...next, civilizations: Object.freeze(civilizations)})           ;
  return withPolitics(withCiv, {...p, compact: 'open'}, [{kind: 'relation', tick: state.tick, town: town.id, trust: p.trust, action: 'compact'}], town.id);
}

function tradeFood(state         , c                                          )            {
  const town = requireTown(state, c.town);
  if (isOutcome(town)) return town;
  const p = state.politics;
  if (p.compact !== 'open') return illegal('Trade needs an open compact.');
  if (!inNeighborRange(state, town)) return illegal('This town is too far from the neighbour to trade.');
  if (town.stock.food - TRADE_FOOD < reserveFor(state, town)) return illegal(`Trade of ${TRADE_FOOD} food would break the local reserve.`);
  // Ore is received only if the stock stays within storage; the food is shipped either way.
  const ore = town.stock.ore + TRADE_ORE <= STORAGE_CAP ? TRADE_ORE : 0;
  const next = withSettlement(state, town.id, Object.freeze({
    ...town, stock: Object.freeze({...town.stock, food: town.stock.food - TRADE_FOOD, ore: town.stock.ore + ore}),
  }));
  return withPolitics(next, {...p, tradedFood: p.tradedFood + TRADE_FOOD}, [
    {kind: 'relation', tick: state.tick, town: town.id, trust: p.trust, action: 'trade'},
  ], town.id);
}

function found(state         , command                                   )            {
  const p = state.politics;
  const centre = state.tiles[command.tile];
  if (centre) {
    if (command.tile === p.neighborTile || chebyshev(centre, state.tiles[p.neighborTile]) <= 1) {
      return illegal('The neighbour marker holds its land; choose another site.');
    }
    if (p.claims.some(k => chebyshev(centre, state.tiles[k.tile]) <= 1)) {
      return illegal('An outpost holds nearby land; choose another site.');
    }
  }
  const r = rulesV2.apply(projectV2(state), command             );
  if (!r.ok) return r;
  return {ok: true, state: restoreV3(r.state, p), events: r.events                      };
}

// Season and V2 commands: delegated to RulesV2 on the projection; politics is restored unchanged.
function delegate(state         , command           )            {
  const r = rulesV2.apply(projectV2(state), command);
  if (!r.ok) return r;
  return {ok: true, state: restoreV3(r.state, state.politics), events: r.events                      };
}

function applyCommand(state         , command           )            {
  switch (command.kind) {
    case 'charter': return charter(state, command);
    case 'claim-border': return claimBorder(state, command);
    case 'aid': return aid(state, command);
    case 'compact': return compact(state, command);
    case 'trade-food': return tradeFood(state, command);
    case 'found': return found(state, command                                     );
    default: return delegate(state, command             );
  }
}

export const rulesV3          = Object.freeze({
  apply(state         , command           )            {
    try {
      const problem = stateV3Problem(state);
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
