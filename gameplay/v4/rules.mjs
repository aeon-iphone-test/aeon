// RulesV4: From Hearth to Commonwealth. Research and era advancement are handled here; outposts and compacts
// are delegated to RulesV3 and then adjusted by the surveying and civic-records effects; the season is delegated
// to RulesV3 and followed by the season effects. Refusals never mutate and never publish events.
// One result per call; the engine owns revision and tick.
                                                      
                                                                                                                     
import {RESEARCH, TECHNOLOGIES} from '../../m5-contracts.mjs';
import {rulesV3} from '../v3/rules.mjs';
import {stateV4Problem, projectV3, restoreV4, eraIndex} from './adapter.mjs';
import {
  AGRARIAN_ORE,
  AGRARIAN_TOOLS,
  CIVIC_REFUND_KNOWLEDGE,
  ERAS,
  FOUNDATION_KNOWLEDGE,
  FOUNDING_POPULATION,
  GOAL,
  SURVEY_REFUND_WOOD,
  UNCONTESTED_RANGE,
} from './balance.mjs';
import {applySeasonEffects} from './effects.mjs';

                                         
                                                 

const illegal = (message        )            => ({ok: false, code: 'illegal-action', message});
const invalidCommand = (message        )            => ({ok: false, code: 'invalid-command', message});
const invalidState = (message        )            => ({ok: false, code: 'invalid-state', message});
const PLAYER = 'player';

const isTech = (t         )                  => (TECHNOLOGIES                      ).includes(t);
const manhattan = (a                        , b                        ) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function commandProblem(command         )                {
  if (typeof command !== 'object' || command === null) return 'Command must be an object.';
  const c = command                           ;
  if (c.kind === 'research') {
    return typeof c.town === 'string' && isTech(c.technology) ? null : 'Research needs a town and a known technology.';
  }
  if (c.kind === 'advance-era') {
    return typeof c.town === 'string' ? null : 'Advancing the era needs a town.';
  }
  return null;
}

const withSettlement = (state         , id        , next            )          =>
  Object.freeze({...state, settlements: Object.freeze(state.settlements.map(s => s.id === id ? next : s))})           ;

const findTown = (state         , id        )                         => state.settlements.find(s => s.id === id);

function research(state         , c                                        )            {
  const town = findTown(state, c.town);
  if (!town) return illegal('Choose an existing town.');
  const campaign = state.campaign;
  if (campaign.technologies.includes(c.technology)) return illegal('That technology is already researched.');
  const cost = RESEARCH[c.technology];
  if (eraIndex(cost.era) > eraIndex(campaign.era)) return illegal(`${c.technology} waits for the ${cost.era} era.`);
  const civ = state.civilizations.find(x => x.id === PLAYER);
  if (town.stock.knowledge < cost.knowledge || town.stock.wood < cost.wood || !civ || civ.knowledge < cost.knowledge) {
    return illegal(`Research costs ${cost.knowledge} knowledge and ${cost.wood} wood at this town.`);
  }
  const spent = withSettlement(state, town.id, Object.freeze({
    ...town,
    stock: Object.freeze({...town.stock, knowledge: town.stock.knowledge - cost.knowledge, wood: town.stock.wood - cost.wood}),
  }));
  const next = Object.freeze({
    ...spent,
    civilizations: Object.freeze(spent.civilizations.map(x => x.id === PLAYER
      ? Object.freeze({...x, knowledge: x.knowledge - cost.knowledge}) : x)),
    campaign: Object.freeze({...campaign, technologies: Object.freeze([...campaign.technologies, c.technology])}),
  })           ;
  return {ok: true, state: next, events: Object.freeze([{kind: 'technology', tick: state.tick, town: town.id, technology: c.technology}])};
}

function advanceEra(state         , c                                           )            {
  const town = findTown(state, c.town);
  if (!town) return illegal('Choose an existing town.');
  const campaign = state.campaign;
  const civ = state.civilizations.find(x => x.id === PLAYER);
  if (!civ) return illegal('The civilization is missing.');
  const era = campaign.era;
  if (era === 'industrial') return illegal('There is no era after Industrial.');
  const has = (e             ) => campaign.technologies.some(t => RESEARCH[t].era === e);
  const next              = ERAS[eraIndex(era) + 1];
  let target            ;
  let civKnowledge = civ.knowledge;
  if (era === 'foundation') {
    if (!has('foundation')) return illegal('Agrarian needs a founding technology.');
    const pops = state.settlements.map(s => s.population).sort((a, b) => b - a);
    if (pops.length < 2 || pops[0] + pops[1] < FOUNDING_POPULATION) {
      return illegal(`Agrarian needs two towns totalling ${FOUNDING_POPULATION} population.`);
    }
    if (town.stock.knowledge < FOUNDATION_KNOWLEDGE || civKnowledge < FOUNDATION_KNOWLEDGE) {
      return illegal(`Agrarian costs ${FOUNDATION_KNOWLEDGE} knowledge at the acting town.`);
    }
    target = Object.freeze({...town, stock: Object.freeze({...town.stock, knowledge: town.stock.knowledge - FOUNDATION_KNOWLEDGE})});
    civKnowledge -= FOUNDATION_KNOWLEDGE;
  } else {
    if (!has('agrarian')) return illegal('Industrial needs an agrarian technology.');
    if (state.politics.objective !== 'achieved') return illegal('Industrial needs a completed Border Accord.');
    const domestic = Math.max(0, ...Object.values(state.network.deliveredOre));
    if (domestic < AGRARIAN_ORE) return illegal(`Industrial needs ${AGRARIAN_ORE} ore delivered between your towns.`);
    if (town.stock.tools < AGRARIAN_TOOLS) return illegal(`Industrial spends ${AGRARIAN_TOOLS} tools at the acting town.`);
    target = Object.freeze({...town, stock: Object.freeze({...town.stock, tools: town.stock.tools - AGRARIAN_TOOLS})});
  }
  const moved = withSettlement(state, town.id, target);
  const civilizations = moved.civilizations.map(x => x.id === PLAYER
    ? Object.freeze({...x, knowledge: civKnowledge, era: next}) : x);
  const out = Object.freeze({
    ...moved,
    civilizations: Object.freeze(civilizations),
    campaign: Object.freeze({...campaign, era: next}),
  })           ;
  return {ok: true, state: out, events: Object.freeze([{kind: 'era', tick: state.tick, town: town.id, era: next}])};
}

// Outposts and compacts: V3 decides legality and effects; surveying and civic records adjust afterwards.
function delegateWithEffects(state         , command           )            {
  const r = rulesV3.apply(projectV3(state), command);
  if (!r.ok) return r;
  const next = restoreV4(r.state, state.campaign);
  const events = r.events                      ;
  if (command.kind === 'claim-border' && state.campaign.technologies.includes('surveying')) {
    const tile = next.tiles[command.tile];
    const neighbor = next.tiles[next.politics.neighborTile];
    if (manhattan(tile, neighbor) > UNCONTESTED_RANGE) {
      const refunded = withSettlement(next, command.town, Object.freeze({
        ...findTown(next, command.town) ,
        stock: Object.freeze({...findTown(next, command.town) .stock, wood: findTown(next, command.town) .stock.wood + SURVEY_REFUND_WOOD}),
      }));
      return {ok: true, state: refunded, events};
    }
  }
  if (command.kind === 'compact' && state.campaign.technologies.includes('civic-records') && state.politics.claims.length >= 1) {
    const town = findTown(next, command.town) ;
    const civilizations = next.civilizations.map(x => x.id === PLAYER
      ? Object.freeze({...x, knowledge: x.knowledge + CIVIC_REFUND_KNOWLEDGE}) : x);
    const refunded = withSettlement(Object.freeze({...next, civilizations: Object.freeze(civilizations)})           , command.town, Object.freeze({
      ...town, stock: Object.freeze({...town.stock, knowledge: town.stock.knowledge + CIVIC_REFUND_KNOWLEDGE}),
    }));
    return {ok: true, state: refunded, events};
  }
  return {ok: true, state: next, events};
}

// Season: V3 (V2 economy) first, then the technology effects, with stock events for the effect deltas.
function season(state         )            {
  const eventTick = state.tick + 1;
  const r = rulesV3.apply(projectV3(state), {kind: 'advance'});
  if (!r.ok) return r;
  const after = restoreV4(r.state, state.campaign);
  const origins = (r.events                      )
    .filter((e)                                            => e.kind === 'shipment' && e.amount > 0)
    .map(e => e.from);
  const effects = applySeasonEffects(after, origins);
  const extra            = [];
  effects.state.settlements.forEach((s, i) => {
    const before = after.settlements[i];
    for (const resource of ['food', 'wood', 'stone', 'ore', 'tools', 'knowledge']         ) {
      const delta = s.stock[resource] - before.stock[resource];
      if (delta !== 0) extra.push({kind: 'stock', tick: eventTick, settlement: s.id, resource, delta});
    }
  });
  return {ok: true, state: effects.state, events: Object.freeze([...(r.events                      ), ...extra])};
}

// Campaign goal: industrial era, logistics, completed accord, domestic ore >= 4, and a stocked town.
function goalMet(state         )                         {
  const c = state.campaign;
  if (c.objective === 'achieved') return undefined;
  if (c.era !== 'industrial' || !c.technologies.includes('logistics') || state.politics.objective !== 'achieved') return undefined;
  if (!Object.values(state.network.deliveredOre).some(n => n >= GOAL.ore)) return undefined;
  return state.settlements.find(s => s.stock.food >= GOAL.food && s.stock.tools >= GOAL.tools);
}

function finish(state         , out    , eventTick        )            {
  const town = goalMet(out.state);
  if (!town) return out;
  const achieved = Object.freeze({...out.state, campaign: Object.freeze({...out.state.campaign, objective: 'achieved'         })})           ;
  return {
    ok: true,
    state: achieved,
    events: Object.freeze([...out.events, {kind: 'campaign-achieved', tick: eventTick, town: town.id}           ]),
  };
}

function applyCommand(state         , command           )            {
  switch (command.kind) {
    case 'research': return research(state, command);
    case 'advance-era': return advanceEra(state, command);
    case 'advance': return season(state);
    default: return delegateWithEffects(state, command             );
  }
}

export const rulesV4          = Object.freeze({
  apply(state         , command           )            {
    try {
      const problem = stateV4Problem(state);
      if (problem) return invalidState(problem);
      const bad = commandProblem(command);
      if (bad) return invalidCommand(bad);
      const out = applyCommand(state, command);
      if (!out.ok) return out;
      const eventTick = command.kind === 'advance' ? state.tick + 1 : state.tick;
      return finish(state, out, eventTick);
    } catch {
      // Fail closed: an unexpected fault never yields a partial state.
      return invalidState('Rules could not evaluate this state.');
    }
  },
});

