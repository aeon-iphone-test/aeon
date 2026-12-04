// D3 rival realms: pure proposal, legality and diplomacy rules over three V6 realms on one board.
// No physical state is mutated here. Realm commands are proposed and judged, then the engine submits them through
// each realm's own RegionPort. Claims, truces and trust are returned as values. Deterministic: no clock, no random,
// stable ties, and a fixed count of candidates per realm.
                                                                                 
                                                                                                                                                        
import {CLAIM_LIFETIME, MAX_AI_ACTIONS, TRUCE_DURATION_TURNS, TRUCE_RENEWAL_TRUST} from '../polity-contracts.mjs';
import {demandOf, potentials} from './depth.mjs';

// ---- Model constants (integers). Documented model choices, not claims about real diplomacy. ----
export const REALMS                     = Object.freeze([1, 2, 3]             );
export const CLAIM_CAP = 3;            // scarce reservations per realm
export const CLAIM_RANGE = 3;          // Chebyshev distance from the realm's own settlement
export const CLAIM_TURNS = CLAIM_LIFETIME;         // a claim lapses after this many turns unless founded on
export const TRUCE_TURNS = TRUCE_DURATION_TURNS;          // a truce is a short commitment
export const TRUCE_RENEW_TRUST = TRUCE_RENEWAL_TRUST;
export const TRUCE_MIN_TRUST = 3;      // trust needed to offer a truce
export const TRUCE_BLOCK_RANGE = 3;    // no claims within this range of a truce partner's settlement
export const WITHDRAW_TRUST_COST = 2;
export const EROSION_RANGE = 4;        // expansion this close to another realm, while uncommitted, erodes trust
export const EROSION_COST = 1;
export const TRUST_MIN = 0;
export const TRUST_MAX = 6;
export const START_TRUST = 2;
export const RECOVERY_TRUST = 1;      // a quiet turn (no change in trust, no truce) restores this much
export const RIVALRY_TRUST = 1;        // at or below this, the pair is in rivalry when no truce holds
export const FOUND_SPACING = 3;
export const MAX_TOWNS_PER_REALM = 12;
export const ROUTE_SEARCH_MARGIN = 4;  // the estimate's search box beyond the two towns
export const HUNGER_FLOOR = 0;
export const FOOD_SURPLUS_MARGIN = 4;  // food above twice the reserve, before a food town may turn to materials

const clamp = (n        , lo        , hi        ) => Math.min(hi, Math.max(lo, n));
const chebyshev = (a                        , b                        ) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const manhattan = (a                        , b                        ) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const pairKey = (a         , b         ) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const isLand = (t         ) => t !== 'water';
const peopleOf = (t                                                 ) => t.youth + t.adults + t.elders;

export function realmOf(state             , realm         ) {
  return state.realms.find(r => r.id === realm);
}
export function townsOf(state             , realm         ) {
  return realmOf(state, realm)?.state.base.towns ?? [];
}
export function board(state             )             {
  return state.realms[0] .state.base;
}
function tileAt(world            , id        )                   {
  return world.world.tiles[id];
}

// A geography view over the board's own tiles. It gives potentials and nothing else; route planning is estimated.
const tileView            = Object.freeze({
  season: () => 0         ,
  tile: (w                     , id        ) => w.tiles[id],
  route: () => undefined,
});

export function landValue(world            , tileId        )         {
  const t = tileAt(world, tileId);
  if (!t) return 0;
  const p = potentials(world.world, tileView, tileId, 0);
  return p.food + p.timber + p.ore;
}

// Estimate of a walkable route between two tiles: a bounded Dijkstra inside the two towns' box plus a margin, with
// the same terrain costs the mock geography uses. Labelled as an estimate: the real port decides.
                                                        
const ESTIMATE_CACHE_LIMIT = 512;
const estimates = new WeakMap                                                  ();
export function estimateRoute(world            , from        , to        )                       {
  const size=world.world.tiles.length;
  if(!Object.isFrozen(world.world)||!Number.isInteger(from)||!Number.isInteger(to)||
     from<0||to<0||from>=size||to>=size)return deriveRoute(world,from,to);
  const key=from*size+to;
  let cache=estimates.get(world.world);
  if(!cache){cache=new Map();estimates.set(world.world,cache);}
  if(cache.has(key))return cache.get(key)??undefined;
  const calculated=deriveRoute(world,from,to);
  if(cache.size===ESTIMATE_CACHE_LIMIT)cache.delete(cache.keys().next().value );
  cache.set(key,calculated?Object.freeze(calculated):null);
  return cache.get(key)??undefined;
}
function deriveRoute(world            , from        , to        )                       {
  const a = tileAt(world, from), b = tileAt(world, to);
  if (!a || !b || from === to) return undefined;
  const w = world.world;
  const x0 = Math.max(0, Math.min(a.x, b.x) - ROUTE_SEARCH_MARGIN), x1 = Math.min(w.width - 1, Math.max(a.x, b.x) + ROUTE_SEARCH_MARGIN);
  const y0 = Math.max(0, Math.min(a.y, b.y) - ROUTE_SEARCH_MARGIN), y1 = Math.min(w.height - 1, Math.max(a.y, b.y) + ROUTE_SEARCH_MARGIN);
  const step = (t         ) => (t === 'plain' || t === 'forest' ? 1 : t === 'hill' ? 2 : t === 'mountain' ? 3 : -1);
  const dist = new Map                ([[from, 0]]);
  const prevCap = new Map                ([[from, 2]]);
  const done = new Set        ();
  for (;;) {
    let u = -1, best = Infinity;
    for (const [id, d] of dist) if (!done.has(id) && (d < best || (d === best && id < u))) { best = d; u = id; }
    if (u < 0) break;
    if (u === to) break;
    done.add(u);
    const t = w.tiles[u];
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]         ) {
      const x = t.x + dx, y = t.y + dy;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const v = w.tiles[y * w.width + x];
      const s = step(v.terrain);
      if (s < 0) continue;
      const d = best + s;
      if (d < (dist.get(v.id) ?? Infinity) && d <= 40) {
        dist.set(v.id, d);
        const cap = Math.min(prevCap.get(u) , v.terrain === 'hill' || v.terrain === 'mountain' ? 1 : 2);
        prevCap.set(v.id, cap);
      }
    }
  }
  if (!dist.has(to)) return undefined;
  const hops = Math.max(1, manhattan(a, b));
  return {cost: Math.ceil(hops / 2), capacity: prevCap.get(to) ?? 1};
}

// ---- Relations, stance and trust -----------------------------------------------------------------------------
export function relationOf(state             , a         , b         )                       {
  const key = pairKey(a, b);
  return state.relations.find(r => pairKey(r.a, r.b) === key);
}
function truceActive(rel                      , turn        ) {
  return !!rel && rel.stance === 'truce' && rel.until > turn;
}
function stanceFor(trust        , truce         )         {
  if (truce) return 'truce';
  return trust <= RIVALRY_TRUST ? 'rivalry' : 'uncommitted';
}
function setRelation(relations                     , a         , b         , patch                   )             {
  const key = pairKey(a, b);
  return relations.map(r => pairKey(r.a, r.b) === key ? {...r, ...patch} : r);
}
export function initialRelations()                      {
  const out             = [];
  for (const a of REALMS) for (const b of REALMS) if (a < b) {
    out.push(Object.freeze({a, b, trust: START_TRUST, stance: 'uncommitted'          , until: 0}));
  }
  return Object.freeze(out);
}

// Settlement distance between two realms: the nearest pair of towns.
export function nearestGap(state             , a         , b         )         {
  let best = Infinity;
  const board0 = board(state);
  for (const ta of townsOf(state, a)) for (const tb of townsOf(state, b)) {
    const ca = tileAt(board0, ta.tile) , cb = tileAt(board0, tb.tile) ;
    best = Math.min(best, chebyshev(ca, cb));
  }
  return best;
}

// ---- Legality: the same checks the engine runs before a command reaches a realm port -------------------------
// Returns a reason when the command must not be submitted, or null when it may be. A refusal here is an ordinary
// proposal outcome; it never holds up the world.
export function legal(state             , realm         , command               )                {
  const r = realmOf(state, realm);
  if (!r) return 'Unknown realm.';
  const world = board(state);
  const own = r.state.base.towns;
  switch (command.type) {
    case 'found-expedition':
      if(!state.claims.some(x=>x.realm===realm&&x.tile===command.tile))return 'An expedition must use your own active claim.';
      return legal(state,realm,{type:'found',tile:command.tile,name:command.name});
    case 'found': {
      const t = tileAt(world, command.tile);
      if (!t) return 'Choose a tile on the map.';
      if (!isLand(t.terrain)) return 'Towns cannot stand on water.';
      if (own.length >= MAX_TOWNS_PER_REALM) return 'The realm has no room for another town.';
      for (const other of state.realms) for (const town of other.state.base.towns) {
        const ot = tileAt(world, town.tile) ;
        if (chebyshev(t, ot) < FOUND_SPACING) return 'Found further from other towns.';
      }
      const claim = state.claims.find(c => c.tile === command.tile);
      if (claim && claim.realm !== realm) return 'A rival claim holds this land.';
      return null;
    }
    case 'mark-claim': {
      const t = tileAt(world, command.tile);
      if (!t) return 'Choose a tile on the map.';
      if (!isLand(t.terrain)) return 'Claims need land.';
      if (state.claims.filter(c => c.realm === realm).length >= CLAIM_CAP) return 'The realm holds its three claims already.';
      if (state.claims.some(c => c.tile === command.tile)) return 'Someone already claims this tile.';
      for (const other of state.realms) for (const town of other.state.base.towns) {
        if (town.tile === command.tile) return 'A town already stands here.';
      }
      const near = own.some(town => chebyshev(tileAt(world, town.tile) , t) <= CLAIM_RANGE);
      if (!near) return `Claims lie within ${CLAIM_RANGE} tiles of your own town.`;
      for (const other of REALMS) {
        if (other === realm || !truceActive(relationOf(state, realm, other), state.turn)) continue;
        const blocked = townsOf(state, other).some(town => chebyshev(tileAt(world, town.tile) , t) <= TRUCE_BLOCK_RANGE);
        if (blocked) return 'A truce forbids claims this close to that realm.';
      }
      return null;
    }
    case 'offer-truce': {
      if (command.realm === realm) return 'A realm cannot truce with itself.';
      if (!realmOf(state, command.realm)) return 'Unknown realm.';
      const rel = relationOf(state, realm, command.realm) ;
      if (truceActive(rel, state.turn)) return 'The truce is already in force.';
      if (rel.trust < TRUCE_MIN_TRUST) return `A truce needs trust of at least ${TRUCE_MIN_TRUST}.`;
      return null;
    }
    case 'renew-truce': {
      if (command.realm === realm) return 'A realm cannot truce with itself.';
      const rel=relationOf(state,realm,command.realm);
      if (!truceActive(rel,state.turn)||rel .until!==state.turn+1) return 'Renew only immediately before a truce expires.';
      if (rel .trust<TRUCE_RENEW_TRUST) return 'Renewal needs trust of at least '+TRUCE_RENEW_TRUST+'.';
      return null;
    }
    case 'withdraw-truce': {
      const rel = relationOf(state, realm, command.realm);
      if (!rel || !truceActive(rel, state.turn)) return 'There is no truce to withdraw from.';
      return null;
    }
    case 'set-workshop-meal-reserve':
      return own.some(t=>t.id===command.town)?null:'That Craft town is not yours.';
    case 'resettle-town':
      return own.some(t=>t.id===command.town)&&own.some(t=>t.id===command.sponsor)?null:'Resettlement needs two of your own towns.';
    case 'set-focus':
    case 'build-workbench':
    case 'build-tool-housing':
    case 'build-housing':
      return own.some(t => t.id === command.town) ? null : 'That town is not yours.';
    case 'accept-work-placement':
    case 'open-route':
      return own.some(t => t.id === command.from) && own.some(t => t.id === command.to) ? null : 'Routes join your own towns.';
    case 'set-food-road-reserve':
    case 'close-route':
      return r.state.base.routes.some(x => x.id === command.route) ? null : 'That route is not yours.';
    default:
      return null;
  }
}

// Resolves one political command. Returns claims and relations; the engine publishes them with the realm ports.
export function resolve(state             , realm         , command                  ) 
                                                                                                     {
  const reason = legal(state, realm, command);
  if (reason) return {ok: false, reason};
  if (command.type === 'mark-claim') {
    let relations             = [...state.relations];
    // Expansion near another realm, while not committed, erodes trust with that realm.
    for (const other of REALMS) {
      if (other === realm) continue;
      const near = townsOf(state, other).some(town => chebyshev(tileAt(board(state), town.tile) , tileAt(board(state), command.tile) ) <= EROSION_RANGE);
      if (!near || truceActive(relationOf(state, realm, other), state.turn)) continue;
      const rel = relationOf(state, realm, other) ;
      const trust = clamp(rel.trust - EROSION_COST, TRUST_MIN, TRUST_MAX);
      relations = setRelation(relations, realm, other, {trust, stance: stanceFor(trust, false)});
    }
    const claims = [...state.claims, Object.freeze({tile: command.tile, realm, established: state.turn})];
    return {ok: true, claims: Object.freeze(claims), relations: Object.freeze(relations)};
  }
  if (command.type === 'offer-truce' || command.type === 'renew-truce') {
    const relations = setRelation(state.relations, realm, command.realm, {
      stance: 'truce', until: state.turn + TRUCE_TURNS,
    });
    return {ok: true, claims: state.claims, relations: Object.freeze(relations)};
  }
  // withdraw-truce: the explicit withdrawal costs trust, and the truce ends now.
  const rel = relationOf(state, realm, command.realm) ;
  const trust = clamp(rel.trust - WITHDRAW_TRUST_COST, TRUST_MIN, TRUST_MAX);
  const relations = setRelation(state.relations, realm, command.realm, {trust, stance: stanceFor(trust, false), until: 0});
  return {ok: true, claims: state.claims, relations: Object.freeze(relations)};
}

// After a turn: truces expire on their clock; expansion that founded a town near a rival (while uncommitted) erodes
// trust; stances are recomputed from trust and truce. Pure; returns all relations.
export function afterTurn(before             , after             )                      {
  let relations             = after.relations.map(r => ({...r}));
  // Founding erosion: a new town near another realm's town, while not in truce.
  for (const realm of REALMS) {
    const prior = new Set(townsOf(before, realm).map(t => t.id));
    for (const town of townsOf(after, realm)) {
      if (prior.has(town.id)) continue;
      for (const other of REALMS) {
        if (other === realm) continue;
        const near = townsOf(after, other).some(o => chebyshev(tileAt(board(after), o.tile) , tileAt(board(after), town.tile) ) <= EROSION_RANGE);
        const rel = relations.find(r => pairKey(r.a, r.b) === pairKey(realm, other)) ;
        if (!near || truceActive(rel, after.turn)) continue;
        const trust = clamp(rel.trust - EROSION_COST, TRUST_MIN, TRUST_MAX);
        relations = setRelation(relations, realm, other, {trust, stance: stanceFor(trust, false)})              ;
      }
    }
  }
  // Quiet recovery: a pair whose trust did not change over the turn, and is not in truce, gains one point.
  // Erosion during the turn lowers trust, so a turn of expansion never recovers in the same turn.
  // Expiry and stance: a truce ends at its turn; the stance follows trust otherwise.
  relations = relations.map(r => {
    const truce = r.stance === 'truce' && r.until > after.turn;
    const prior = before.relations.find(x => pairKey(x.a, x.b) === pairKey(r.a, r.b));
    const quiet = !truce && prior !== undefined && prior.trust === r.trust;
    const trust = quiet ? clamp(r.trust + RECOVERY_TRUST, TRUST_MIN, TRUST_MAX) : r.trust;
    return {...r, trust, stance: stanceFor(trust, truce), until: r.until};
  });
  return Object.freeze(relations.map(r => Object.freeze(r)));
}

// Claims lapse after CLAIM_TURNS, and a claim becomes a town once its realm founds on it. The engine applies this with
// afterTurn; it is pure and separate because the contract's afterTurn returns relations only.
export function claimsAfterTurn(before             , after             )                   {
  const townTiles = new Set(after.realms.flatMap(r => r.state.base.towns.map(t => t.tile)));
  void before;
  return Object.freeze(after.claims.filter(c => after.turn - c.established < CLAIM_TURNS && !townTiles.has(c.tile)));
}

// ---- Candidate generation and ranking ------------------------------------------------------------------------
                                                                                                                      
                                                                                       

const FAMILY_ORDER = ['food', 'land', 'market', 'commitment', 'stability']         ;

// Every candidate is checked for legality now, so a proposal is never stale when it is returned.
export function propose(state             , realm         , limit        )                      {
  const cap = clamp(Math.floor(limit), 0, MAX_AI_ACTIONS);
  const r = realmOf(state, realm);
  if (!r || cap === 0) return Object.freeze([]);
  const world = board(state);
  const base = r.state.base;
  const candidates              = [];

  // Food: hungry towns get a food focus, and a food route from a surplus town when one can be estimated.
  for (const town of base.towns) {
    const demand = demandOf(peopleOf(town), 1         );
    const hungry = town.warnings.includes('hunger') || town.stocks.food < demand;
    if (hungry && town.focus !== 'food') {
      const cmd = {type: 'set-focus'         , town: town.id, focus: 'food'         };
      if (!legal(state, realm, cmd)) candidates.push({family: 'food', score: 100 + (demand - town.stocks.food), motive: 'food-reserve', command: cmd});
    }
    if (hungry) {
      for (const surplus of base.towns) {
        if (surplus.id === town.id) continue;
        const spare = surplus.stocks.food - demandOf(peopleOf(surplus), 1         ) - 2;
        if (spare < 1) continue;
        if (base.routes.some(x => x.from === surplus.id && x.to === town.id)) continue;
        const route = estimateRoute(base, surplus.tile, town.tile);
        if (!route) continue;
        const cmd = {type: 'open-route'         , from: surplus.id, to: town.id, good: 'food'         };
        if (surplus.stocks.timber < route.cost) continue;
        candidates.push({family: 'market', score: 90 + Math.min(spare, route.capacity) * 2 - route.cost, motive: 'haul-access', command: cmd});
        break;
      }
    }
    if (hungry) {
      const granary = {type: 'set-programs'         , priorities: ['granary'         ]};
      if (!legal(state, realm, granary)) candidates.push({family: 'food', score: 95, motive: 'food-reserve', command: granary});
    }
  }

  // Land: the best legal new town site, and the best legal claim within range of an own town.
  let bestLand                                           ;
  let bestClaim                                           ;
  const unlanded = base.towns.length === 0;
  const available = world.world.tiles.filter(t => isLand(t.terrain) &&
    (!state.claims.some(c => c.tile === t.id && c.realm !== realm)) &&
    (unlanded || base.towns.some(town => chebyshev(tileAt(world, town.tile) , t) <= CLAIM_RANGE)));
  // Check no more than 64 preliminary sites in depth, independent of runner speed. The unlanded case
  // favours food-ready geography; an established realm can evaluate nearby specialized land.
  const coarse = (t     ) => 2*t.fertility + Number(t.terrain==='plain')*25
    + Number(t.waterAccess)*10 - Number(t.climate==='cold')*10;
  const rankedLand=available.sort((a,b)=>coarse(b)-coarse(a)||a.id-b.id);
  const landCheck=rankedLand.filter(t=>!legal(state, realm, {type:'found',tile:t.id,name:'Claim '+t.id})).slice(0,64);
  const claimCheck=unlanded?[]:rankedLand.filter(t=>!legal(state, realm, {type:'mark-claim',tile:t.id})).slice(0,64);
  for(const t of landCheck){
    const p=potentials(world.world,tileView,t.id,0);
    const value=unlanded?4*p.food+Math.min(15,p.timber)+Math.min(5,p.ore):landValue(world,t.id);
    if(value>=2&&(!bestLand||value>bestLand.value))bestLand={tile:t.id,value};
  }
  for(const t of claimCheck){
    const value=landValue(world,t.id);
    if(value>=2&&(!bestClaim||value>bestClaim.value))bestClaim={tile:t.id,value};
  }
  // Land never outranks food: while a town is hungry, land scores stay below the hunger candidates (95 and up).
  if (bestLand) candidates.push({family: 'land', score: Math.min(85, 60 + bestLand.value), motive: 'productive-land',
    command: {type: 'found', tile: bestLand.tile, name: 'Claim ' + bestLand.tile}});
  if (bestClaim) candidates.push({family: 'land', score: Math.min(85, 40 + bestClaim.value), motive: 'productive-land',
    command: {type: 'mark-claim', tile: bestClaim.tile}});

  // Specialization: a town with ore or timber potential, on materials, when tools are short.
  const tools = base.towns.reduce((n, t) => n + t.stocks.tools, 0);
  for (const town of base.towns) {
    if (town.focus === 'materials' || tools >= 4) continue;
    // Hysteresis: a town on food leaves food only with a comfortable surplus, so a need that was just met does not
    // send it straight back (the oscillation the harness measured without this rule).
    if (town.focus === 'food' && town.stocks.food < 2 * demandOf(peopleOf(town), 1         ) + FOOD_SURPLUS_MARGIN) continue;
    const p = potentials(world.world, tileView, town.tile, 0);
    if (p.timber + p.ore < 2) continue;
    candidates.push({family: 'market', score: 50 + p.timber + p.ore, motive: 'productive-land',
      command: {type: 'set-focus', town: town.id, focus: 'materials'}});
    break;
  }

  // Commitment: offer a truce to the nearest rival with trust, when land is scarce near home.
  for (const other of REALMS) {
    if (other === realm) continue;
    const rel = relationOf(state, realm, other) ;
    if (truceActive(rel, state.turn) || rel.trust < TRUCE_MIN_TRUST) continue;
    const gap = nearestGap(state, realm, other);
    if (!Number.isFinite(gap) || gap > 8) continue;
    const cmd = {type: 'offer-truce'         , realm: other};
    if (legal(state, realm, cmd)) continue;
    candidates.push({family: 'commitment', score: 45 + (gap <= 5 ? 20 : 0), motive: 'keep-commitment', command: cmd});
  }

  // Rank: best score first; ties by family order, then by command text. Keep the best of each family first.
  const byteOrder = (a       ,b       ) => a < b ? -1 : a > b ? 1 : 0;
  const ranked = [...candidates].sort((x, y) => y.score - x.score
    || FAMILY_ORDER.indexOf(x.family) - FAMILY_ORDER.indexOf(y.family)
    || byteOrder(JSON.stringify(x.command),JSON.stringify(y.command)));
  const chosen              = [];
  const families = new Set        ();
  for (const c of ranked) {
    if (chosen.length >= cap) break;
    if (families.has(c.family)) continue;
    families.add(c.family);
    chosen.push(c);
  }
  for (const c of ranked) {
    if (chosen.length >= cap) break;
    if (!chosen.includes(c)) chosen.push(c);
  }
  if (chosen.length === 0) return Object.freeze([]);
  return Object.freeze(chosen.map(c => Object.freeze({command: c.command, motive: c.motive})));
}

export const polityRules           = Object.freeze({
  initialRelations,
  propose,
  resolve,
  afterTurn,
});

