// Pure autonomous rival treaty renewal decision (gameplay, no I/O, no mutation, no clock, no randomness).
// The ACTOR is an explicit rival, 2 or 3. Its eligible partners are the other two realms of {1, 2, 3}.
// Engine boundary: the current world is at season N. The last actually settled audit must have turn N. Observations
// of the actor's own towns must cover N and N-1. A renewal is eligible only if the truce expires exactly at N+1
// (relation.until === N+1). An audit for N-1 is stale; an audit for N+1 is misaligned; both decline.
// Eligibility per partner: an existing truce (stance 'truce'), trust at least 4 (TRUCE_RENEWAL_TRUST, polity-contracts.mts),
// and the actor's own Civil Charter. Renewal is one bounded decision per actor, with a canonical tie.
// Reasons (per actor direction, judged only from the actor's own towns and the settled trade with that partner):
//   essential-import : the actor bought food into its town T, and T was hungry on N and N-1 (same town, continuing).
//   reserved-export  : the actor sold food out of its town T, the sale left the source stock at or above its actual
//                      source reserve (quote.sourceReserve), T was not hungry on N or N-1, and at least two earlier
//                      completed paid sales of the same kind (same source town, same partner, reserve kept) exist.
// A positive paid export is never called profit: no margin is computed or guessed.
// Inputs are normalized audit summaries from qa/gameplay/paid-audit-reader.mts. Rejected raw audits never reach here.

export const TRUCE_RENEWAL_TRUST = 4;   // polity-contracts.mts (TRUCE_RENEWAL_TRUST)
export const REALMS = [1, 2, 3]         ;
                          
                              

                                   
                                                                           
                                                           
                                                                                             
   
                                     
                                                                                  
                                                                       
   
                                                                                                      
                                                                      
                                                                                           
                                    
                                                        
               
                                
                                 
                                                                     
                                                                                                          
                                                                                                                  
   
                                                                       
                                       
                                                                                                             
                                                                                                         
   

const fail = (why        )        => { throw new Error(`rival-treaty-policy: ${why}`); };
const COMPLETED = new Set(['audited-close', 'lot']);

function validate(input             ) {
  if (input.actor !== 2 && input.actor !== 3) fail('actor must be an explicit rival, 2 or 3');
  if (!Number.isSafeInteger(input.season) || input.season < 2) fail('season must be an integer of at least 2');
  if (!Array.isArray(input.actorTechs) || !Array.isArray(input.relations) || !Array.isArray(input.history) ||
      !Array.isArray(input.actorObservations) || typeof input.settled !== 'object' || input.settled === null) fail('input malformed');
  for (const r of input.relations) {
    if (!Number.isSafeInteger(r.a) || !Number.isSafeInteger(r.b) || !Number.isFinite(r.trust) || !Number.isSafeInteger(r.until)) fail('relation malformed');
  }
}

const relationBetween = (rels                     , a        , b        ) =>
  rels.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a));
const hungryAt = (obs                             , turn        , town        )                 => {
  const o = obs.find(x => x.turn === turn);
  if (!o) return null;
  const t = o.towns.find(x => x.id === town);
  return t ? t.hungry : null;
};

export function decideRivalTreaty(input             )                 {
  validate(input);
  const N = input.season;
  const actor = input.actor;
  const declined             = [];
  const none = ()                 => ({renew: false, actor, partner: null, reason: null, text: null, evidence: null,
    declined: Object.freeze([...declined])});
  const declineAll = (code        )                 => {
    for (const p of REALMS) if (p !== actor) declined.push({partner: p, code});
    return none();
  };

  // Boundary first: the settled audit must be exactly season N.
  if (input.settled.turn === N - 1) return declineAll('stale-audit');
  if (input.settled.turn === N + 1) return declineAll('misaligned-audit');
  if (input.settled.turn !== N) return declineAll('misaligned-audit');
  if (!input.actorTechs.includes('civil-charter')) return declineAll('no-civil-charter');
  // History: strictly increasing and all settled before N.
  const h = input.history;
  for (let i = 0; i < h.length; i++) {
    if (!Number.isSafeInteger(h[i] .turn) || h[i] .turn >= N || (i > 0 && h[i] .turn <= h[i - 1] .turn)) return declineAll('chronology');
  }
  // The actor's own town observations must cover N and N-1.
  if (!input.actorObservations.some(o => o.turn === N) || !input.actorObservations.some(o => o.turn === N - 1)) {
    return declineAll('stale-observation');
  }

                                                                                                                      
  const candidates              = [];
  // Evaluate one completed paid FOOD lot between the actor and a partner. Returns a candidate or a decline code.
  const evaluate = (trade            , p       )                                                          => {
    if (trade.turn !== N) return {ok: false, code: 'chronology'};
    if (trade.to.realm === actor) {
      // Import into the actor's own town. Same-town, continuing shortage only.
      if (trade.cost <= 0) return {ok: false, code: 'unpaid-import'};
      const nowHungry = hungryAt(input.actorObservations, N, trade.to.town);
      const prevHungry = hungryAt(input.actorObservations, N - 1, trade.to.town);
      if (nowHungry === null || prevHungry === null) return {ok: false, code: 'no-town-history'};
      if (!(nowHungry && prevHungry)) return {ok: false, code: 'no-same-town-shortage'};
      return {ok: true, cand: {partner: p, reason: 'essential-import', trade, score: 2}};
    }
    // Export out of the actor's own town.
    if (trade.sourceReserve === null || trade.sourceAfter === null) return {ok: false, code: 'reserve-unknown'};
    if (trade.sourceAfter < trade.sourceReserve) return {ok: false, code: 'reserve-breached'};
    const nowHungry = hungryAt(input.actorObservations, N, trade.from.town);
    const prevHungry = hungryAt(input.actorObservations, N - 1, trade.from.town);
    if (nowHungry === null || prevHungry === null) return {ok: false, code: 'no-town-history'};
    if (nowHungry || prevHungry) return {ok: false, code: 'same-town-hunger'};
    // Repeated sales must come from DISTINCT verified seasons. Two lots inside one close count once.
    const seasons = new Set        ();
    for (const a of h) {
      if (a.pairedTreasury !== 'verified' || a.netZero !== true) continue;
      const qualifies = a.trades.some(t => t.turn === a.turn && t.from.realm === actor && t.from.town === trade.from.town &&
        t.to.realm === p && t.good === 'food' && COMPLETED.has(t.status) && t.posted > 0 && t.cost > 0 &&
        t.sourceAfter !== null && t.sourceReserve !== null && t.sourceAfter >= t.sourceReserve);
      if (qualifies) seasons.add(a.turn);
    }
    if (seasons.size < 2) return {ok: false, code: 'no-repeated-sales'};
    return {ok: true, cand: {partner: p, reason: 'reserved-export', trade, score: 1}};
  };

  for (const p of REALMS) {
    if (p === actor) continue;
    const rel = relationBetween(input.relations, actor, p);
    if (!rel) { declined.push({partner: p, code: 'no-relation'}); continue; }
    if (rel.stance !== 'truce') { declined.push({partner: p, code: 'not-truce'}); continue; }
    if (rel.until !== N + 1) { declined.push({partner: p, code: 'not-expiring'}); continue; }
    if (!(rel.trust >= TRUCE_RENEWAL_TRUST)) { declined.push({partner: p, code: 'trust-below-4'}); continue; }
    if (input.settled.pairedTreasury !== 'verified' || input.settled.netZero !== true) { declined.push({partner: p, code: 'uninsured'}); continue; }
    const between = input.settled.trades.filter(t => (t.from.realm === actor && t.to.realm === p) || (t.from.realm === p && t.to.realm === actor));
    if (between.length === 0) { declined.push({partner: p, code: 'no-trade'}); continue; }
    // Every completed, posted FOOD lot between this pair is evaluated, so an unrelated lot cannot hide a relevant one.
    const food = between.filter(t => t.good === 'food' && t.posted > 0 && COMPLETED.has(t.status));
    if (food.length === 0) {
      declined.push({partner: p, code: between.some(t => t.good !== 'food') ? 'not-food' : 'no-settled-quantity'});
      continue;
    }
    const outcomes = food.map(t => evaluate(t, p));
    const hit = outcomes.find(o => o.ok);
    if (hit && hit.ok) candidates.push(hit.cand);
    else declined.push({partner: p, code: (outcomes[0]                  ).code});
  }

  if (candidates.length === 0) return none();
  // One bounded decision. Canonical tie: higher score, then larger posted quantity, then lower partner realm.
  candidates.sort((a, b) => (b.score - a.score) || (b.trade.posted - a.trade.posted) || (a.partner - b.partner));
  const pick = candidates[0] ;
  const t = pick.trade;
  const text = pick.reason === 'essential-import'
    ? `Actor ${actor} renews with realm ${pick.partner}: its town ${t.to.town} bought ${t.posted} food last season and stayed hungry on the two settled seasons.`
    : `Actor ${actor} renews with realm ${pick.partner}: its town ${t.from.town} sold ${t.posted} food last season, kept its source reserve, after earlier reserve-kept sales.`;
  return Object.freeze({
    renew: true, actor, partner: pick.partner, reason: pick.reason, text,
    evidence: Object.freeze({season: N, settledTurn: t.turn, good: t.good, posted: t.posted, cost: t.cost,
      from: t.from, to: t.to, sourceAfter: t.sourceAfter, sourceReserve: t.sourceReserve}),
    declined: Object.freeze([...declined]),
  });
}
