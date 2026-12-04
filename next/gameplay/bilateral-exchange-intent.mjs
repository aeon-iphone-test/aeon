// Pure bilateral intent selector for a rival-to-rival food exchange (gameplay, no I/O, no mutation, no clock, no randomness).
// It proposes preserving access to one settled food exchange between the two rivals 2 and 3 only when BOTH sides have a
// measurable, independent reason, and the truce actually expires at the next settlement (until === N+1).
//   buyer  : its own town that bought the food was hungry on N-1 and N (continuing shortage).
//   seller : its own source town was NOT hungry on N-1 or N, the sale left the source stock at or above its true reserve,
//            and it made paid, reserve-kept food sales from that same town in at least two DISTINCT earlier seasons.
//   truce  : stance 'truce', trust at least 4 (TRUCE_RENEWAL_TRUST), and until === N+1.
// Canonical tie: lots are judged in order of more units, then higher cost, then lower lot id; the first that qualifies wins.
// One intent at most. Inputs are plain evidence; the selector never reads the runtime, a save, a player command, or a consent.

export const TRUCE_RENEWAL_TRUST = 4;
                          

                                    
                                                                                 
                                                                           
                                                                     
                                                                     
                                                                                                                      
   
                                                                             
                                                                                                        
                               
                                                                                                      
                                                                                           
   

const fail = (why        )        => { throw new Error(`bilateral-exchange-intent: ${why}`); };

export function selectBilateralIntent(input             )         {
  const N = input.season;
  if (!Number.isSafeInteger(N) || N < 2) fail('season must be an integer of at least 2');
  if (!Array.isArray(input.lots)) fail('lots must be an array');
  for (const l of input.lots) {
    if (l.buyer === l.seller || (l.buyer !== 2 && l.buyer !== 3) || (l.seller !== 2 && l.seller !== 3)) fail(`lot ${l.id} is not a 2 and 3 exchange`);
    if (!Number.isSafeInteger(l.units) || l.units < 1 || !Number.isSafeInteger(l.cost) || l.cost < 1) fail(`lot ${l.id} needs positive units and cost`);
  }
  const declined                                   = [];
  const truceCodes           = [];
  if (!input.truce) truceCodes.push('no-truce');
  else {
    if (input.truce.stance !== 'truce') truceCodes.push('not-truce');
    if (input.truce.until !== N + 1) truceCodes.push('not-expiring');
    if (!(input.truce.trust >= TRUCE_RENEWAL_TRUST)) truceCodes.push('trust-below-4');
  }
  const ordered = [...input.lots].sort((a, b) => (b.units - a.units) || (b.cost - a.cost) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const l of ordered) {
    const codes           = [...truceCodes];
    if (!(l.buyerTownHungry[0] && l.buyerTownHungry[1])) codes.push('buyer-no-continuing-shortage');
    if (l.sellerTownHungry[0] || l.sellerTownHungry[1]) codes.push('seller-town-hungry');
    if (l.sourceBefore - l.units < l.sourceReserve) codes.push('seller-below-reserve');
    const distinct = new Set(l.sellerPriorSettledSeasons.filter(s => Number.isSafeInteger(s) && s < N));
    if (distinct.size < 2) codes.push('seller-history-short');
    if (codes.length === 0) {
      return Object.freeze({intent: 'preserve-exchange', lot: l.id, buyer: l.buyer, seller: l.seller,
        reasons: Object.freeze([`buyer town ${l.buyerTown} hungry on ${N - 1} and ${N}`,
          `seller town ${l.sellerTown} not hungry, reserve kept, ${distinct.size} earlier paid sales in distinct seasons`,
          `truce with trust ${input.truce .trust} expires at ${N + 1}`]),
        declined: Object.freeze(declined.map(d => Object.freeze({lot: d.lot, codes: Object.freeze(d.codes)})))});
    }
    declined.push({lot: l.id, codes});
  }
  return Object.freeze({intent: 'none', lot: null, buyer: null, seller: null, reasons: Object.freeze([]),
    declined: Object.freeze(declined.map(d => Object.freeze({lot: d.lot, codes: Object.freeze(d.codes)})))});
}
