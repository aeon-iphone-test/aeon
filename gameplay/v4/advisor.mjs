// Read-only advisory queries for player guidance. Pure: they never change state, rules or replay.
// Estimates are exact for the next advance when no other command is taken first; each function says which.
// The forecast (forecast.mts) reproduces the rules' season phases; the rules themselves are the oracle for
// actions. See qa/gameplay/M7-ADVISOR-AUDIT.md for the audit against the real rules.
                                                    
import {rulesV4} from './rules.mjs';
import {oracleAdvance, predictShipments, preLinks} from './forecast.mjs';
import {AGRARIAN_ORE, AGRARIAN_TOOLS, FOUNDING_POPULATION, GOAL, GRANARY_CAP} from './balance.mjs';
import {RESEARCH, TECHNOLOGIES} from '../../m5-contracts.mjs';

                                                                                                                   
                                                  

// Food for one town. `stock` is held now. `produced` and `demand` are this season's production and demand.
// `shipOut` and `shipIn` are food shipments the next advance will make (exact). `granary` is the V4 effect after
// the season (exact). `projected` is food held after the next advance (exact). `reserve` is what the town must keep
// for the season after (exact). `unmet` is this season's shortage; imports cannot cover it this season.
                                    
                                                                               
                                                                                                           
   

// A road and what the next advance will do with it. `amount` is exact; `reason` names the first blocking condition.
                                    
                                                                                                   
   

// The rules' own answer to an action at this town now (exact: the rules are called on the current state).
                                                                                   

const sumMaxPair = (pops                   ) => [...pops].sort((a, b) => b - a).slice(0, 2).reduce((x, y) => x + y, 0);

// The next gates the campaign still needs, in order. Empty when the campaign is achieved. Gates are checked against
// the current stock (not the next season), so the "closest" town is a present-tense hint.
export function campaignBlockers(state         )                     {
  const c = state.campaign;
  if (c.objective === 'achieved') return Object.freeze([]);
  const out            = [];
  const has = (era                           ) => c.technologies.some(t => (era === 'foundation'
    ? t === 'granaries' || t === 'surveying' : t === 'toolmaking' || t === 'civic-records'));
  const accord = state.politics.objective === 'achieved';
  const ore = Math.max(0, ...Object.values(state.network.deliveredOre));
  const tools = Math.max(0, ...state.settlements.map(s => s.stock.tools));
  if (c.era === 'foundation') {
    if (!has('foundation')) out.push({gate: 'foundation', text: 'Research granaries or surveying at a town.'});
    const pop = sumMaxPair(state.settlements.map(s => s.population));
    if (pop < FOUNDING_POPULATION) out.push({gate: 'foundation', text: `Two towns must total ${FOUNDING_POPULATION} population (now ${pop}).`});
  }
  if (c.era !== 'foundation') {
    if (!has('agrarian')) out.push({gate: 'agrarian', text: 'Research toolmaking or civic records at a town.'});
    if (!accord) out.push({gate: 'accord', text: 'Complete the Border Accord: two aids, a compact, an outpost and two trades.'});
    if (ore < AGRARIAN_ORE) out.push({gate: 'agrarian', text: `Deliver ${AGRARIAN_ORE} ore on a road between your towns (now ${ore}).`});
    if (tools < AGRARIAN_TOOLS && c.era === 'agrarian') {
      out.push({gate: 'agrarian', text: `Hold ${AGRARIAN_TOOLS} tools in the town you advance from (best town now ${tools}).`});
    }
  }
  if (c.era === 'industrial' && !c.technologies.includes('logistics')) {
    out.push({gate: 'industrial', text: 'Research logistics at a town.'});
  }
  if (c.era === 'industrial' && c.technologies.includes('logistics') && accord && ore >= GOAL.ore) {
    if (!state.settlements.some(s => s.stock.food >= GOAL.food && s.stock.tools >= GOAL.tools)) {
      // Name the town closest to the goal: the largest progress toward food and tools together.
      const progress = (s                                ) => Math.min(s.stock.food, GOAL.food) + Math.min(s.stock.tools, GOAL.tools);
      const best = [...state.settlements].sort((x, y) => progress(y) - progress(x) || (x.id < y.id ? -1 : 1))[0];
      out.push({gate: 'goal', text: `Hold ${GOAL.food} food and ${GOAL.tools} tools in one town (closest: food ${best.stock.food}, tools ${best.stock.tools}).`});
    }
  }
  return Object.freeze(out);
}

// Food the next advance leaves per town. Exact for the next advance when it is taken with no other command first:
//   projected = stock + produced - met demand - food shipped out + food received + granary effect.
// Shipments are read from the rules' links phase, so exporting towns end at or above their reserve by construction.
export function foodOutlook(state         )                         {
  const pre = preLinks(state);
  const shipments = predictShipments(state);
  const granaries = state.campaign.technologies.includes('granaries');
  return Object.freeze(pre.map(p => {
    const town = state.settlements.find(s => s.id === p.town) ;
    const shipOut = shipments.filter(r => r.from === p.town && r.resource === 'food').reduce((n, r) => n + r.amount, 0);
    const shipIn = shipments.filter(r => r.to === p.town && r.resource === 'food').reduce((n, r) => n + r.amount, 0);
    const beforeGranary = p.stock.food - shipOut + shipIn;
    const granary = granaries && town.priority === 'food' && beforeGranary > 0 && beforeGranary < GRANARY_CAP ? 1 : 0;
    const projected = beforeGranary + granary;
    const status             = p.unmet > 0 ? 'short' : projected < p.nextReserve ? 'tight' : 'ok';
    return Object.freeze({
      town: p.town, stock: town.stock.food, produced: p.producedFood, demand: p.demand, unmet: p.unmet,
      shipOut, shipIn, granary, projected, reserve: p.nextReserve, status,
    });
  }));
}

// Each road and what the next advance does with it (amount exact). A road that ships nothing says why.
export function routeStatus(state         )                         {
  return Object.freeze(predictShipments(state).map(p => Object.freeze({
    road: p.road,
    state: p.amount > 0 ? 'dispatching'          : 'blocked'         ,
    amount: p.amount,
    resource: p.resource,
    reason: p.amount > 0 ? `sends ${p.amount} ${p.resource} next season` : p.reason,
  })));
}

// The rules' answer for the actions a player can take at one town now. Calls the rules on the current state; the
// state is not changed. "Reserve" and trade costs come from the rules, so the messages are the authority.
export function townActions(state         , townId        )                         {
  const commands                                                       = [
    ...TECHNOLOGIES.map(t => [`research ${t} (${RESEARCH[t].knowledge} knowledge, ${RESEARCH[t].wood} wood)`,
      {kind: 'research'         , town: townId, technology: t}]                                                 ),
    ['advance the era', {kind: 'advance-era', town: townId}],
    ['send aid', {kind: 'aid', town: townId}],
    ['open a compact', {kind: 'compact', town: townId}],
    ['trade 2 food for 1 ore', {kind: 'trade-food', town: townId}],
  ];
  return Object.freeze(commands.map(([action, command]) => {
    const r = rulesV4.apply(state, command);
    return Object.freeze({action, ok: r.ok, message: r.ok ? 'available' : r.message});
  }));
}

export {oracleAdvance, preLinks, predictShipments};
