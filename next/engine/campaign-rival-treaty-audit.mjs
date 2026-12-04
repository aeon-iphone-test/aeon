// Runtime validation of current native market settlements from immutable Chronicle replay.
// Adapter source independently verified at Claude gameplay commit fd5a0da.
// This does not change the engine settlement or save format.
// Pure: no mutation, no clock, no guessing. Any unknown key, shape, or arithmetic disagreement throws.
//
// Verified in both directions:
//   forward : each lot's cost is debited to the buyer realm (offer.to) and credited to the seller realm (offer.from),
//             and the per-realm sum equals closing - domesticClosing.
//   reverse : each native settlement maps to exactly one lot by receiptId (`${turn}:${offer.id}`) with the right sign,
//             every lot has exactly one settlement per side, and no settlement lacks a lot.
// Conservation: the three rows sum to zero. Reversibility: closing - sum(settlements) equals domesticClosing.
// The true source reserve (offer.sourceReserve) is retained, and every lot must leave the source at or above it.

                                                                                                                              
                                                                                
                                                                                                                                      
                                                                                                                     
                                
                                     
                                                                                                                 
                                                                         
                                                                   
                                                      
   
                                     
                                                                         
                                                                          
                                                                                                                            
   

const fail = (why        )        => { throw new Error(`native-audit-adapter: ${why}`); };
const isObj = (x         )                           => typeof x === 'object' && x !== null && !Array.isArray(x);
const int = (x         ) => Number.isSafeInteger(x) && (x          ) >= 0;
const ROOT_KEYS = new Set(['turn', 'lots', 'accounts']);
const ROW_KEYS = ['realm', 'opening', 'receipts', 'spent', 'domesticClosing', 'settlements', 'closing'];
const LOT_KEYS = ['offer', 'units', 'cost'];
// The engine's market goods at c9a1edb/030965e (LOCAL_GOODS): food plus exactly the three non-food keys. wood is stored as timber,
// but the offer keeps `wood`, and the adapter preserves the original good name.
const MARKET_GOODS = new Set(['food', 'wood', 'ore', 'tools']);
const ENDPOINT_KEYS = ['realm', 'town'];
const OFFER_KEYS = ['id', 'from', 'to', 'good', 'sourceBefore', 'sourceReserve', 'destinationBefore'];
// Observed engine offer keys (fixture c9a1edb-native-multi-audit-turn34): these are optional, descriptive, and never used for arithmetic.
const OFFER_OPTIONAL = ['executable', 'quote', 'net', 'destinationTarget'];

export function adaptNativeMultiAudit(audit         )               {
  if (!isObj(audit)) fail('audit is not an object');
  for (const k of Object.keys(audit)) if (!ROOT_KEYS.has(k)) fail(`unknown root key: ${k}`);
  if (!int(audit.turn) || audit.turn < 1) fail('turn missing or invalid');
  if (!Array.isArray(audit.lots)) fail('lots missing (a missing lots is not an empty audit)');
  if (!Array.isArray(audit.accounts)) fail('accounts missing');

  // Exactly three distinct realm rows, each with the native keys and nothing else.
  const rows = audit.accounts             ;
  if (rows.length !== 3) fail(`expected exactly three realm rows, got ${rows.length}`);
  const seen = new Set        ();
  const byRealm = new Map                   ();
  for (const r of rows) {
    if (!isObj(r)) fail('account row is not an object');
    for (const k of Object.keys(r)) if (!ROW_KEYS.includes(k)) fail(`unknown account key: ${k} (native rows carry closing, not tradeDelta)`);
    for (const k of ROW_KEYS) if (!(k in r)) fail(`account row lacks ${k}`);
    // Domestic accounting identity, as the engine computes it: closing before settlements = opening + receipts - spent.
    if (![1, 2, 3].includes(r.realm)) fail(`unknown realm ${r.realm}`);
    if (seen.has(r.realm)) fail(`duplicate realm row ${r.realm}`);
    seen.add(r.realm);
    if (!int(r.opening) || !int(r.receipts) || !int(r.spent) || !int(r.domesticClosing) || !int(r.closing)) fail(`realm ${r.realm} has a non-integer or negative balance`);
    if (r.domesticClosing !== r.opening + r.receipts - r.spent) fail(`realm ${r.realm}: domesticClosing is not opening + receipts - spent`);
    if (!Array.isArray(r.settlements)) fail(`realm ${r.realm} settlements missing`);
    for (const s of r.settlements) {
      if (!isObj(s) || typeof s.receiptId !== 'string' || !Number.isSafeInteger(s.delta)) fail(`realm ${r.realm} settlement malformed`);
    }
    byRealm.set(r.realm, r             );
  }
  for (const want of [1, 2, 3]) if (!seen.has(want)) fail(`realm row ${want} missing`);

  // Lots: each must be an engine offer with a true reserve, and a positive quantity.
  const trades                 = [];
  const lotByReceipt = new Map                   ();
  for (const l of audit.lots             ) {
    if (!isObj(l)) fail('lot is not an object');
    for (const k of Object.keys(l)) if (!LOT_KEYS.includes(k)) fail(`unknown lot key: ${k}`);
    if (!isObj(l.offer)) fail('lot lacks an engine offer');
    for (const k of Object.keys(l.offer)) if (!OFFER_KEYS.includes(k) && !OFFER_OPTIONAL.includes(k)) fail(`unknown offer key: ${k}`);
    for (const k of OFFER_KEYS) if (!(k in l.offer)) fail(`offer lacks ${k}`);
    const o = l.offer;
    if (!int(l.units) || l.units < 1) fail(`lot ${o.id} units invalid`);
    if (!Number.isSafeInteger(l.cost) || l.cost <= 0) fail(`lot ${o.id} settled cost must be a positive integer`);
    if (!MARKET_GOODS.has(o.good)) fail(`lot ${o.id}: good ${o.good} is not a market good`);
    for (const e of [o.from, o.to]) {
      if (!isObj(e) || Object.keys(e).some(k => !ENDPOINT_KEYS.includes(k)) || !ENDPOINT_KEYS.every(k => k in e)) fail(`lot ${o.id} endpoint is not typed {realm, town}`);
      if (!Number.isSafeInteger(e.realm) || !Number.isSafeInteger(e.town) || e.town < 0) fail(`lot ${o.id} endpoint is not finite integers`);
    }
    if (o.from.town < 0 || o.to.town < 0) fail(`lot ${o.id} endpoint town invalid`);
    // Physical and destination terms, only where the offer actually captured them.
    if (o.executable !== undefined && (!int(o.executable) || l.units > o.executable)) fail(`lot ${o.id} exceeds its executable quantity`);
    if (o.destinationTarget !== undefined && o.destinationBefore + l.units > o.destinationTarget) fail(`lot ${o.id} exceeds the destination target`);
    if (!int(o.sourceBefore) || !int(o.sourceReserve) || !int(o.destinationBefore)) fail(`lot ${o.id} stock terms invalid`);
    if (o.sourceBefore - l.units < o.sourceReserve) fail(`lot ${o.id} draws the source below its true reserve`);
    if (o.from.realm === o.to.realm) fail(`lot ${o.id} is not between two realms`);
    if (!byRealm.has(o.from.realm) || !byRealm.has(o.to.realm)) fail(`lot ${o.id} names an unknown realm`);
    const receiptId = `${audit.turn}:${o.id}`;
    if (lotByReceipt.has(receiptId)) fail(`duplicate lot ${o.id}`);
    lotByReceipt.set(receiptId, l             );
    trades.push(Object.freeze({id: o.id, good: o.good, turn: audit.turn, status: 'lot', posted: l.units, cost: l.cost,
      from: o.from, to: o.to, sourceBefore: o.sourceBefore, sourceAfter: o.sourceBefore - l.units, sourceReserve: o.sourceReserve,
      destinationBefore: o.destinationBefore, destinationAfter: o.destinationBefore + l.units}));
  }

  // Reverse: every settlement names a lot, with the sign of its side, and every lot has exactly one settlement per side.
  const expectedBy = new Map                (); // `${receiptId}|${realm}` -> expected delta
  for (const [receiptId, l] of lotByReceipt) {
    expectedBy.set(`${receiptId}|${l.offer.to.realm}`, -l.cost);
    expectedBy.set(`${receiptId}|${l.offer.from.realm}`, +l.cost);
  }
  const matched = new Set        ();
  for (const r of byRealm.values()) {
    for (const s of r.settlements) {
      const key = `${s.receiptId}|${r.realm}`;
      if (!expectedBy.has(key)) fail(`realm ${r.realm} settlement ${s.receiptId} names no lot on its side`);
      if (s.delta !== expectedBy.get(key)) fail(`realm ${r.realm} settlement ${s.receiptId} delta ${s.delta} is not the lot cost with the right sign`);
      if (matched.has(key)) fail(`realm ${r.realm} settles ${s.receiptId} twice`);
      matched.add(key);
    }
  }
  if (matched.size !== expectedBy.size) fail('a lot is missing a settlement on one side');

  // Forward conservation: per realm closing - domesticClosing equals the lot flow; reverse by subtracting settlements.
  const flows                                                                                                           = {};
  let total = 0;
  for (const r of byRealm.values()) {
    const settled = r.settlements.reduce((n, s) => n + s.delta, 0);
    const expected = [...expectedBy.entries()].filter(([k]) => k.endsWith(`|${r.realm}`)).reduce((n, [, v]) => n + v, 0);
    const diff = r.closing - r.domesticClosing;
    if (diff !== settled) fail(`realm ${r.realm}: closing - domesticClosing (${diff}) is not the settled sum (${settled})`);
    if (diff !== expected) fail(`realm ${r.realm}: closing - domesticClosing (${diff}) is not the lot flow (${expected})`);
    if (r.closing - settled !== r.domesticClosing) fail(`realm ${r.realm} does not reverse to domesticClosing`);
    if (r.domesticClosing + settled !== r.closing) fail(`realm ${r.realm} does not forward to closing`);
    flows[String(r.realm)] = {closingMinusDomesticClosing: diff, expectedFromLots: expected, reversedClosing: r.closing - settled};
    total += diff;
  }
  if (total !== 0) fail(`conservation: rows sum to ${total}, not zero`);

  return Object.freeze({shape: trades.length ? 'multi' : 'none', turn: audit.turn, trades: Object.freeze(trades),
    pairedTreasury: 'verified', netZero: true, realmRows: Object.freeze([1, 2, 3]), flows: Object.freeze(flows)});
}
