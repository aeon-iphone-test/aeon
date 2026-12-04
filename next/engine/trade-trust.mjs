                                                                  
                                                                  
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';
import {SEASON_MAX, TRUST_BOUND_MAX, trustFromReceipts} from '../gameplay/trade-trust.mjs';
                                                              
import {saveChecksum} from './depth.mjs';
                                                
import {forkTradeSeasonPort, tradeSeasonEngine} from './trade-season.mjs';
                                                                                              
import {array, integer, record, requireValid} from './validation.mjs';
import {isTradePreference} from './trade-preference.mjs';
                                                            
                                                          

export const TRADE_TRUST_VERSION = 11         ;
export const TRADE_TRUST_RULESET = 'aeon-trade-trust-d8.1';
export const MAX_TRADE_TRUST_BYTES = 16 * 1024 * 1024;
const format = 'aeon-trade-trust';
const utf8 = new TextEncoder();
const pairs = [[1, 2], [1, 3], [2, 3]]         ;

                                                                                
                                                                                              
                                                                                            
                                                                                         
                                                                                                                      
                                 
                              
                                                                                                                    
                                                                    
 

function canonical(value         )         {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function assess(world             , receipt                    , credits                      ) {
  const a = Math.min(receipt.from.realm, receipt.to.realm)           ;
  const b = Math.max(receipt.from.realm, receipt.to.realm)           ;
  const relation = world.relations.find(pair => pair.a === a && pair.b === b);
  const clock = credits.find(pair => pair.a === a && pair.b === b);
  requireValid(clock && relation && receipt.turn === world.turn && receipt.delivered > 0 &&
    trucePermitsDelivery(relation, receipt.turn), 'Trust requires a committed in-window delivery.');
  requireValid(clock.lastEligibleSeason < receipt.turn, 'Delivery-trust season was already settled.');
  // The pure policy bounds its season inputs. Rebase the current window only
  // when needed; the persisted marker and receipt keep the absolute turn.
  const season = relation.until <= SEASON_MAX ? receipt.turn : SEASON_MAX - 1;
  const until = relation.until <= SEASON_MAX ? relation.until : SEASON_MAX;
  const input               = {fromRealm: receipt.from.realm, toRealm: receipt.to.realm, fromTown: receipt.from.town,
    toTown: receipt.to.town, good: receipt.good, delivered: receipt.delivered, season,
    reason: receipt.reason === null ? 'complete' : receipt.reason === 'no-deficit' ? 'target' : receipt.reason,
    truceActive: true};
  const lastEligibleSeason = relation.until <= SEASON_MAX ? clock.lastEligibleSeason :
    Math.min(clock.lastEligibleSeason, season - 1);
  const result = trustFromReceipts({a, b, trust: relation.trust, until, lastEligibleSeason}, [input]);
  requireValid((result.reason === 'shipment' || result.reason === 'saturated') &&
    (result.delta === 0 || result.delta === 1) && result.lastEligibleSeason === season &&
    result.trustAfter === relation.trust + result.delta, 'Invalid shipment-trust policy result.');
  const evidence                = Object.freeze({receiptId: receipt.id, a, b, turn: receipt.turn,
    trustBefore: relation.trust, trustAfter: result.trustAfter, delta: result.delta, reason: result.reason});
  const next = credits.map(pair => pair === clock ? Object.freeze({...pair, lastEligibleSeason: receipt.turn}) : pair);
  return {credits: Object.freeze(next), evidence};
}

function snapshot(tradeSeason                  , originTurn        ,
    credits                      , lastTrust                      )                  {
  return Object.freeze({version: TRADE_TRUST_VERSION, ruleset: TRADE_TRUST_RULESET, tradeSeason, originTurn, credits, lastTrust});
}

const trustForks = new WeakMap                                                                                           ();

/** Stage a separate trusted season without mutating the source port. */
export function forkTradeTrustPort(source                , preference                 , market                  )                 {
  const fork = trustForks.get(source);
  requireValid(fork && isTradePreference(preference), 'Invalid trade trust preference fork.');
  return fork(preference, market);
}

function open(initial                 , originTurn        , credits                      , evidence                      ,
    preference                  = 'balanced', market                  )                 {
  let inner = initial;
  let current = snapshot(inner.snapshot(), originTurn, credits, evidence);
  let busy = false;
  const observers = new Set                                            ();
  const handle                 = Object.freeze({
    snapshot: () => current,
    submit(command            ) {
      if (busy) return Object.freeze({ok: false         , reason: 'A command is already in progress.'});
      busy = true;
      try {
        let staged                                       ;
        const draft = forkTradeSeasonPort(inner, (world, receipt) => {
          staged = assess(world, receipt, current.credits);
          return staged?.evidence.delta === 1 ? staged.evidence.trustAfter : undefined;
        }, preference, market);
        const result = draft.submit(command);
        if (!result.ok) return result;
        const next = snapshot(result.state, originTurn, staged?.credits ?? current.credits,
          staged?.evidence ?? current.lastTrust);
        inner = draft;
        current = next;
        for (const observer of [...observers]) {
          try { observer(next); } catch { /* An observer cannot undo a committed turn. */ }
        }
        return Object.freeze({ok: true         , state: next});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                            ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  trustForks.set(handle, (mode, selection) => open(inner, originTurn, current.credits, current.lastTrust, mode, selection));
  return handle;
}

function start(inner                 )                 {
  return open(inner, inner.snapshot().rivalEra.era.world.turn,
    Object.freeze(pairs.map(([a, b]) => Object.freeze({a, b, lastEligibleSeason: -1}))), null);
}

function details(trade                  , origin         , clocks         , evidence         ) {
  requireValid(integer(origin, 0, trade.rivalEra.era.world.turn), 'Invalid trust migration turn.');
  const turn = trade.rivalEra.era.world.turn;
  array(clocks, pairs.length);
  requireValid(clocks.length === pairs.length && Object.getPrototypeOf(clocks) === Array.prototype, 'Expected three pair clocks.');
  const credits = clocks.map((item, index)            => {
    record(item, ['a', 'b', 'lastEligibleSeason']);
    const [a, b] = pairs[index];
    const last = item.lastEligibleSeason;
    requireValid(item.a === a && item.b === b && (last === -1 || integer(last, origin + 1, turn)), 'Invalid pair clock.');
    return Object.freeze({a, b, lastEligibleSeason: last});
  });
  const latest = Math.max(...credits.map(pair => pair.lastEligibleSeason));
  if (evidence === null) {
    requireValid(latest === -1 && (!trade.lastTrade || trade.lastTrade.turn <= origin), 'Missing trust evidence.');
    return {origin, credits: Object.freeze(credits), evidence: null};
  }
  record(evidence, ['receiptId', 'a', 'b', 'turn', 'trustBefore', 'trustAfter', 'delta', 'reason']);
  const receipt = trade.lastTrade;
  const {a, b, trustBefore, trustAfter, delta, reason} = evidence;
  const clock = credits.find(pair => pair.a === a && pair.b === b);
  requireValid(receipt && clock && a === Math.min(receipt.from.realm, receipt.to.realm) &&
    b === Math.max(receipt.from.realm, receipt.to.realm) && evidence.receiptId === receipt.id &&
    evidence.turn === receipt.turn && receipt.turn === latest && latest === clock.lastEligibleSeason &&
    credits.every(pair => pair === clock || pair.lastEligibleSeason !== latest) &&
    integer(trustBefore, 0, TRUST_BOUND_MAX) && integer(trustAfter, 0, TRUST_BOUND_MAX) &&
    ((delta === 1 && reason === 'shipment' && trustAfter === trustBefore + 1) ||
      (delta === 0 && reason === 'saturated' && trustBefore === TRUST_BOUND_MAX && trustAfter === trustBefore)),
    'Invalid shipment-trust evidence.');
  return {origin, credits: Object.freeze(credits), evidence: Object.freeze({...evidence})                 };
}

function pack(tradeSeason        , originTurn        , credits                      , lastTrust                      )         {
  const payload = canonical({format, version: TRADE_TRUST_VERSION, ruleset: TRADE_TRUST_RULESET,
    tradeSeason, originTurn, credits, lastTrust});
  const bytes = utf8.encode(payload);
  const prefix = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.length + prefix.length - 1 <= MAX_TRADE_TRUST_BYTES, 'Trade trust save exceeds 16 MiB.');
  return prefix + payload.slice(1);
}

/** The view receives historical evidence tied to exactly one actual receipt. */
export function trustReceipts(state                 ) {
  const evidence = state.lastTrust;
  const receipt = state.tradeSeason.lastTrade;
  if (!evidence || !receipt) return Object.freeze([]);
  return Object.freeze([Object.freeze({...evidence, id: evidence.receiptId, from: receipt.from.label,
    to: receipt.to.label, delivered: receipt.delivered, good: receipt.good})]);
}

export const tradeTrustEngine = Object.freeze({
  newGame(seed        , progression             , rivals            )                 {
    return start(tradeSeasonEngine.newGame(seed, progression, rivals));
  },
  upgrade(v10        , progression             , rivals            )                 {
    return start(tradeSeasonEngine.resume(v10, progression, rivals));
  },
  encode(state                 )         {
    record(state, ['version', 'ruleset', 'tradeSeason', 'originTurn', 'credits', 'lastTrust']);
    requireValid(state.version === TRADE_TRUST_VERSION && state.ruleset === TRADE_TRUST_RULESET, 'Unsupported trade trust state.');
    const checked = details(state.tradeSeason, state.originTurn, state.credits, state.lastTrust);
    return pack(tradeSeasonEngine.encode(state.tradeSeason), checked.origin, checked.credits, checked.evidence);
  },
  resume(bytes        , progression             , rivals            )                 {
    requireValid(typeof bytes === 'string' && bytes.length <= MAX_TRADE_TRUST_BYTES &&
      utf8.encode(bytes).length <= MAX_TRADE_TRUST_BYTES, 'Trade trust save exceeds 16 MiB.');
    const value = JSON.parse(bytes)           ;
    record(value, ['checksum', 'format', 'version', 'ruleset', 'tradeSeason', 'originTurn', 'credits', 'lastTrust']);
    requireValid(value.format === format && value.version === TRADE_TRUST_VERSION &&
      value.ruleset === TRADE_TRUST_RULESET && typeof value.tradeSeason === 'string', 'Unsupported trade trust save.');
    const inner = tradeSeasonEngine.resume(value.tradeSeason, progression, rivals);
    const checked = details(inner.snapshot(), value.originTurn, value.credits, value.lastTrust);
    requireValid(pack(value.tradeSeason, checked.origin, checked.credits, checked.evidence) === bytes,
      'Trade trust save is noncanonical or checksum does not match.');
    return open(inner, checked.origin, checked.credits, checked.evidence);
  },
});
