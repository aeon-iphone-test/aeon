// gameplay/rival-economy.mts: a bounded, deterministic seasonal focus policy for rival towns. Pure: a real snapshot in, a frozen
// decision out. No engine import, no mutation, no randomness, no clock. It changes nothing by itself; the optional commands are
// only a proposal in the engine's existing vocabulary (set-focus), and DOT decides whether to wire them.
//
// What a choice is worth, from the same declarations the engine's rules support (economic-demand.mts):
//   food option      W_FOOD x the food it can produce that the town actually needs (demand not already held), plus
//                    W_SURPLUS x the food it produces beyond its own demand (the surplus the engine ships to partners)
//   materials option W_MATERIAL x the timber and ore it can produce that the engine's own buffer (BUFFER_NEED) or its housing
//                    need is short of
//   craft option     W_TOOL x the tool runs its stocks can execute, up to the tool buffer the engine already holds
// No value is invented: every shortfall is the engine's own buffer, the recorded housing rule, or the resident's food demand.
// An option is feasible only when the recorded state can execute it: food needs land food and workforce; materials needs land
// yield and workforce; craft needs workforce and ore and timber on hand. An infeasible option is never chosen.
//
// The rule, in plain words: food shortage that the land can meet comes first, because demand is the reason a town exists. A
// town changes its focus only when its current focus is feasible and another feasible option is worth at least HYSTERESIS more.
// A near tie keeps the current focus, so a town cannot flip back and forth season after season. Ties between options are broken
// in the fixed order food, materials, craft. A town whose current focus cannot execute, a town with no feasible gain, and any town
// that is not a rival are left unchanged.
//
// Research basis (D10-ECONOMY-RESEARCH.md, integrated d718b346): rival-only exchanges continue undisturbed; the demand that matters is
// the resident's and the recipe's, not an expanding price table; protected domestic reserves are not sold; a route or focus that
// is lost must show an observed production or reserve consequence. Funded programs are recorded as context and do not change a
// focus choice, because the granary's relief is to stability, not to food.
import {foodOf, industryOf, housingOf, programsOf, declareRealm} from './economic-demand.mjs';
                                                                                      
import {HOUSING_COST_TIMBER, HOUSING_MAX, workersOf} from './depth.mjs';
import {BUFFER_NEED} from './region.mjs';

export const RIVAL_REALMS = [2, 3]         ;
export const W_FOOD = 4;        // per unit of needed food the focus can produce
export const W_MATERIAL = 2;    // per unit of needed timber the focus can produce
export const W_TOOL = 1;        // per tool run the stocks can execute
export const W_SURPLUS = 1;     // per unit of food produced beyond the town's own demand: surplus the engine ships to partners
export const HYSTERESIS = 3;    // a switch needs at least this much more than the current focus
export const OPTIONS                   = Object.freeze(['food', 'materials', 'craft']           );

                              
                        
                             
                                                                                                                 
                                                                                   
 

                                                
                                                                                                                                           
                                            

                             
                         
                        
                       
                     
                              
                              
                                           
                                                                                                                       
                                                                                                                                      
 

                                       
                         
                          
                                        
                           
 

const isInt = (v         , lo        , hi        )              =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

// The materials a focus would actually produce this season, mirroring the engine's materials rule: timber first, then ore.
function materialsOf(t              )                                {
  const workforce = workersOf(t);
  const timber = Math.min(workforce, t.potentials.timber);
  const ore = Math.min(workforce - timber, t.potentials.ore);
  return {timber, ore};
}

// The value of each focus, from the declarations. Pure: the town is read, never changed.
export function optionsOf(t              , season        )                         {
  const food = foodOf({...t, focus: 'food'}, season);
  const foodNeeded = Math.max(0, food.demand - food.held);
  const foodFeasible = food.blocker !== 'no-workforce' && food.blocker !== 'no-land-food' && food.producible > 0;
  const surplusFood = foodFeasible ? Math.max(0, food.producible - foodNeeded) : 0;
  const foodValue = foodFeasible ? W_FOOD * Math.min(food.producible, foodNeeded) + W_SURPLUS * surplusFood : 0;

  // Materials: the timber and ore the focus would produce, against the engine's buffer for each and the housing timber a crowded town needs.
  const mat = materialsOf(t);
  const housing = housingOf(t);
  const housingTimber = housing.gap > 0 && t.housing < HOUSING_MAX ? Math.max(0, HOUSING_COST_TIMBER - t.stocks.timber) : 0;
  const timberShort = Math.max(Math.max(0, BUFFER_NEED - t.stocks.timber), housingTimber);
  const oreShort = Math.max(0, BUFFER_NEED - t.stocks.ore);
  const materialFeasible = workersOf(t) > 0 && mat.timber + mat.ore > 0;
  const materialValue = materialFeasible ? W_MATERIAL * Math.min(mat.timber + mat.ore, timberShort + oreShort) : 0;

  // Craft: the tool runs the stocks can execute now, against the tool buffer the engine already holds.
  const craft = industryOf({...t, focus: 'craft'});
  const toolShort = Math.max(0, BUFFER_NEED - t.stocks.tools);
  const craftFeasible = craft.craftCapacity > 0 && craft.runs > 0;
  const craftValue = craftFeasible ? W_TOOL * Math.min(craft.runs, toolShort) : 0;

  return Object.freeze([
    Object.freeze({focus: 'food'         , feasible: foodFeasible, value: foodValue,
      note: foodFeasible ? (foodNeeded > 0 ? 'feeds real unmet demand' : 'no unmet demand') : 'no workforce or no land food'}),
    Object.freeze({focus: 'materials'         , feasible: materialFeasible, value: materialValue,
      note: materialFeasible ? (timberShort + oreShort > 0 ? 'timber or ore short of the buffer or housing' : 'no material shortfall')
        : 'no workforce or no land yield'}),
    Object.freeze({focus: 'craft'         , feasible: craftFeasible, value: craftValue,
      note: craftFeasible ? (toolShort > 0 ? 'tool buffer short and runs executable' : 'tool buffer already held') : 'no workforce, ore, or timber to run'}),
  ]);
}

// The choice for one town. Pure and deterministic.
export function chooseTown(realm        , t              , season        , ctx               )             {
  const options = optionsOf(t, season);
  const fundedContext = programsOf(ctx).filter(p => p.funded).map(p => p.program);
  const rival = (RIVAL_REALMS                     ).includes(realm);
  const from = t.focus;
  const keep = (reason            , to        = from)             => Object.freeze({
    realm, town: t.town, from, to, action: 'unchanged'         , reason, options: Object.freeze(options),
    fundedContext: Object.freeze(fundedContext), command: null,
  });
  if (!rival) return keep('not-a-rival');

  const current = options.find(o => o.focus === from);
  if(!current)return keep('no-feasible-gain');
  // A focus that cannot execute is production the recorded state cannot run: it is left exactly as it is.
  if (!current.feasible) return keep('current-infeasible-unchanged');
  const feasible = options.filter(o => o.feasible && o.value > 0);
  if (feasible.length === 0) return keep('no-feasible-gain');

  // The best feasible option; ties broken in the fixed order food, materials, craft.
  let best = feasible[0] ;
  for (const o of feasible) if (o.value > best.value) best = o;
  if (best.focus === from) return keep('no-feasible-gain');
  // Near ties keep the current focus: switch only when the gain reaches the hysteresis.
  if (best.value - current.value < HYSTERESIS) return keep('keep-current-near-tie');

  const reason             = best.focus === 'food' ? 'switch-to-food' : best.focus === 'materials' ? 'switch-to-materials' : 'switch-to-craft';
  return Object.freeze({realm, town: t.town, from, to: best.focus, action: 'switch'         , reason, options: Object.freeze(options),
    fundedContext: Object.freeze(fundedContext), command: Object.freeze({type: 'set-focus'         , town: t.town, focus: best.focus})});
}

// The decision for one realm's towns, in town-id order, from the real snapshot. The same input always gives the same decision.
export function decideRealm(realm        , towns                         , season        , ctx               )                       {
  for (const t of towns) {
    if (!isInt(t.town, 0, 10_000) || !isInt(t.youth, 0, 10_000) || !isInt(t.adults, 0, 10_000) || !isInt(t.elders, 0, 10_000)) {
      throw new Error(`invalid town ${realm}.${t.town}`);
    }
  }
  declareRealm(realm, towns, ctx);   // the same declaration the rest of the economy uses; it throws on invalid state
  const ordered = [...towns].sort((a, b) => a.town - b.town);
  const choices = ordered.map(t => chooseTown(realm, t, season, ctx));
  return Object.freeze({realm, season, towns: Object.freeze(choices), changes: choices.filter(c => c.action === 'switch').length});
}
