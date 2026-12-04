// gameplay/rival-focus-proposal.mts: a deterministic, bounded adapter from the rival focus policy (rival-economy.mts) to the
// engine's proposal vocabulary. Pure: integers and frozen records in, a frozen plan out. No engine import, no mutation, no
// randomness, no clock. It proposes; the engine decides, through its own gate, whether a proposal is executed.
//
// The engine gives each rival realm at most MAX_AI_ACTIONS (3) proposals per season, shared by every family: food emergency,
// land, routes, programs, truces and focus. So an adapter cannot add to a full list. It may only use a slot that already
// belongs to the rival focus stream. Ownership, in the order it is applied:
//   1. Food emergency. Any ordinary proposal with motive 'food-reserve' (set-focus food, granary, high tax) is kept exactly. A
//      town that is hungry (the engine's hunger warning, or food below its demand) is never given a new focus by this adapter.
//   2. Territorial, research and truce proposals are kept exactly. The adapter never touches them.
//   3. The rival focus slot. An ordinary set-focus with motive 'productive-land' (the specialization stream) is the one slot the
//      adapter may fill. Each such slot is replaced, in order, by the adapter's accepted proposals. A slot with no accepted
//      replacement keeps its ordinary proposal.
//   A town named by a food-emergency proposal is owned by it and is never given a second focus command.
//
// The list length never grows and no ordinary proposal is dropped, except a focus slot that the adapter replaces with a
// legal, accepted focus command.
//
// Food floor (conservative, next season). A town may leave food only when its current food stock covers the larger of this
// season's and next season's demand, because a town on another focus produces no food during the next season. A switch below
// that floor is excluded with reason 'food-floor', whatever its gain.
//
// Canonical order, one tie-break for every list this module produces: higher gain first, then lower realm id, then lower town id.
import {decideRealm} from './rival-economy.mjs';
                                                                                      
import {foodOf} from './economic-demand.mjs';

export const MAX_FOCUS_PROPOSALS = 16;

// A town as the adapter reads it: the same declarations the rival policy reads, plus the engine's own warnings.
                                                     
                                       
 

                                                                                                      
                                            

                                
                         
                                 
                                                                                                           
                       
                                                                                                         
 

                                                                                                                                              
               

// The food gate on a switch away from food. 'reserve' is the default: the town's stock must cover this season's and next
// season's demand with no food production (the engine's real rule is food' = food + produced - demand; incoming shipments are
// never counted). 'coarse' is the earlier one-season floor, kept only to reproduce it. 'off' exists only for counterfactuals.
                                                    
                                                           

// An ordinary proposal, as the engine's chooser returns it. The command and motive are the only fields this module reads.
                                   
                                                                                                                     
                          
 

// The rival focus slot: an ordinary set-focus that is not food emergency. Only these may be replaced.
export function isRivalFocusSlot(p                  )          {
  return p.command.type === 'set-focus' && p.motive !== 'food-reserve';
}
                                                                                                                 

                            
                         
                          
                                               
                                               
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// The canonical comparator: higher gain first, then lower realm, then lower town. Pure and total for distinct (realm, town).
export function compareFocusProposals(a               , b               )         {
  return (b.gain - a.gain) || (a.realm - b.realm) || (a.command.town - b.command.town);
}

// A town is in food emergency when the engine warns of hunger, or its food stock is below what its residents need now.
export function isHungry(t               , season        )          {
  if (t.warnings.includes('hunger')) return true;
  return t.stocks.food < foodOf({...t, focus: 'food'}, season).demand;
}

// The conservative next-season food floor. A town leaving food produces no food during the next season, so its stock alone
// must cover the larger of this season's and next season's demand. Anything less is a switch that starves the town.
export function foodFloor(t               , season        )         {
  const next = ((season + 1) % 4)          ;
  return Math.max(foodOf({...t, focus: 'food'}, season).demand, foodOf({...t, focus: 'food'}, next).demand);
}

// The second-season reserve: the stock that covers this season's demand and next season's, with no production and no
// incoming food. The engine's real rule makes this the stock left after two seasons on a non-food focus.
export function foodReserveNeed(t               , season        )         {
  const next = ((season + 1) % 4)          ;
  return foodOf({...t, focus: 'food'}, season).demand + foodOf({...t, focus: 'food'}, next).demand;
}

// Plans the rival focus changes for one realm this season. `ownedTowns` lists every town an ordinary proposal already names.
export function planRivalFocus(realm        , towns                          , season        , ctx               ,
  ownedTowns                   , limit        , options              = {})            {
  const gate           = options.foodGate ?? 'reserve';
  if (!isInt(limit, 0, MAX_FOCUS_PROPOSALS)) throw new Error(`invalid proposal limit ${limit}`);
  const byTown = new Map(towns.map(t => [t.town, t]));
  const owned = new Set(ownedTowns);
  const decision = decideRealm(realm, towns, season, ctx);
  const candidates                  = [];
  const excluded                   = [];

  for (const c of decision.towns) {
    if (c.action !== 'switch' || !c.command) continue;
    const fact = byTown.get(c.town) ;
    if (isHungry(fact, season)) { excluded.push({realm, town: c.town, reason: 'food-emergency'}); continue; }
    if (owned.has(c.town)) { excluded.push({realm, town: c.town, reason: 'owned-by-food-emergency'}); continue; }
    // Food focus is owned by the food emergency, never by this adapter: a town moving to food is a surplus choice, not a need.
    if (c.to === 'food') { excluded.push({realm, town: c.town, reason: 'food-owned-by-emergency'}); continue; }
    if (gate === 'coarse' && c.from === 'food' && fact.stocks.food < foodFloor(fact, season)) {
      excluded.push({realm, town: c.town, reason: 'food-floor'});
      continue;
    }
    if (gate === 'reserve' && c.from === 'food' && fact.stocks.food < foodReserveNeed(fact, season)) {
      excluded.push({realm, town: c.town, reason: 'food-reserve-short'});
      continue;
    }
    const current = c.options.find(o => o.focus === c.from) ;
    const best = c.options.find(o => o.focus === c.to) ;
    candidates.push(Object.freeze({
      realm, command: Object.freeze({type: 'set-focus'         , town: c.command.town, focus: c.command.focus}),
      motive: 'productive-land'         , from: c.from, gain: best.value - current.value,
    }));
  }

  candidates.sort(compareFocusProposals);
  const proposals = candidates.slice(0, limit);
  for (const c of candidates.slice(limit)) excluded.push({realm, town: c.command.town, reason: 'over-limit'});
  excluded.sort((a, b) => a.town - b.town);
  return Object.freeze({realm, season, proposals: Object.freeze(proposals), excluded: Object.freeze(excluded)});
}

// Composes the rival list: every ordinary proposal is kept in its place, except that each rival focus slot is replaced, in
// order, by the next adapter proposal the caller accepts. The adapter list is taken in canonical order, so the first accepted
// proposal fills the first slot. A proposal that duplicates an ordinary one is never added. The output has the same length as
// the ordinary list.
export function composeWithOrdinary                            (ordinary              , adapter                          ,
  keyOf                                                    , accepts                               ) 
                                 {
  const taken = new Set(ordinary.map(item => keyOf(item)));
  const queue                  = [];
  for (const p of adapter) {
    const key = keyOf(p);
    if (taken.has(key) || !accepts(p)) continue;
    taken.add(key);
    queue.push(p);
  }
  const out                           = [];
  for (const item of ordinary) {
    if (isRivalFocusSlot(item) && queue.length > 0) out.push(queue.shift() );
    else out.push(item);
  }
  return Object.freeze(out);
}
