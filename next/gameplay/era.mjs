import {consumeInformationPermit,INFORMATION_COST} from './information-admission.mjs';
// gameplay/era.mts: D4 technology and historical progression for the player realm. Original data: five abstract
// technologies in a validated DAG, two starter choices, knowledge from committed play, and gates on player commands.
// Pure rules: no Date, no Math.random, no I/O. Rival realms keep their D3 autonomous behaviour and are not gated here.
                                                                                 
                                                                                                                              
import {TECHS} from '../era-contracts.mjs';

import {consumeIndustrialPermit} from './industrial-admission.mjs';
export const PLAYER          = 1;
export const KNOWLEDGE_MAX = 40;     // knowledge is a bounded nonnegative integer
export const BASE_GAIN = 1;          // per advancing turn while the player holds a settlement
export const ROUTE_GAIN = 1;         // per advancing turn while a player route delivered goods
export const TURN_GAIN_CAP = 2;      // production and routes together, per advancing turn
export const MILESTONE_GAIN = 1;     // once per achievement, never repeated
export const STOCKPILE_FOOD = 20;    // a player town holds more food than its endowment alone could (14)

                           
                        
                                                                            
                                                          
                                                   
                                                   
                           
 

// Original abstract data. Starter technologies have no prerequisites; the others need a starter and an observed institution.
export const TECH_DATA                                         = Object.freeze({
  granaries: {cost: 3, needsAny: [], needsAll: [], achievementsAny: [], achievementsAll: [], unlocks: 'granary program'},
  surveying: {cost: 3, needsAny: [], needsAll: [], achievementsAny: [], achievementsAll: [], unlocks: 'player claims'},
  guilds: {cost: 5, needsAny: ['granaries', 'surveying'], needsAll: [], achievementsAny: ['stockpile', 'active-haul', 'workshop-practice'],
    achievementsAll: [], unlocks: 'clinic program'},
  'civil-charter': {cost: 5, needsAny: ['granaries', 'surveying'], needsAll: [], achievementsAny: ['working-claim', 'agreement'],
    achievementsAll: [], unlocks: 'high tax band'},
  commons: {cost: 8, needsAny: [], needsAll: ['guilds', 'civil-charter'], achievementsAny: [],
    achievementsAll: ['public-service', 'agreement'], unlocks: 'commonwealth era'},
  'public-health': {cost: 12, needsAny: [], needsAll: ['commons'], achievementsAny: [],
    achievementsAll: ['public-service'], unlocks: 'one funded recovery placement'},
  'paired-casting': {cost: 12, needsAny: [], needsAll: ['commons', 'guilds'], achievementsAny: [], achievementsAll: [],
    unlocks: 'one paired casting batch'},
  'information-networks': {cost:INFORMATION_COST,needsAny:[],needsAll:['industrial-logistics'],achievementsAny:[],achievementsAll:[],unlocks:'compare four seasons of Granary funding'},
  'industrial-logistics': {cost:10,needsAny:[],needsAll:['commons','freight-scheduling'],achievementsAny:[],achievementsAll:[],unlocks:'coordinate Paired Casting and a funded tools dispatch in one close'},
  'corridor-charter': {cost:14,needsAny:[],needsAll:['commons','freight-scheduling'],achievementsAny:[],achievementsAll:[],unlocks:'refit an idle tools road for local food or construction timber'},
  'workbench-plans': {cost:12, needsAny:[], needsAll:['commons','paired-casting'], achievementsAny:[], achievementsAll:[], unlocks:'build a durable tool bench for one-worker Craft towns'},
  'field-tools': {cost: 10, needsAny: [], needsAll: ['granaries','freight-scheduling'], achievementsAny: [], achievementsAll: [], unlocks: 'spend one tool on a selected farm in a normal close'},
  'freight-scheduling': {cost: 8, needsAny: [], needsAll: ['commons','paired-casting'], achievementsAny: [], achievementsAll: ['active-haul'],
    unlocks: 'one selected domestic tools road gets the first share of its existing supply'},
});

export const STARTERS                        = Object.freeze(['granaries', 'surveying']                );
const PROGRAM_TECH                                                   = Object.freeze({granary: 'granaries', clinic: 'guilds', roads: undefined});

// Checks the DAG at rest: known names, no cycles, starters are exactly the techs without prerequisites, and every
// technology is reachable from a starter through satisfiable requirements. An empty list means valid.
export function dagProblems(data                                         = TECH_DATA)           {
  const problems           = [];
  const known = new Set        (TECHS);
  for (const t of TECHS) {
    const d = data[t];
    for (const p of [...d.needsAny, ...d.needsAll]) {
      if (!known.has(p)) problems.push(`${t} needs unknown ${p}`);
      if (p === t) problems.push(`${t} needs itself`);
    }
  }
  // Cycle check by depth-first search over requirement edges.
  const state = new Map                         ();
  const visit = (t            , path          )       => {
    const s = state.get(t);
    if (s === 'done') return;
    if (s === 'open') { problems.push(`cycle through ${[...path, t].join(' > ')}`); return; }
    state.set(t, 'open');
    const d = data[t];
    for (const p of [...d.needsAny, ...d.needsAll]) if (known.has(p)) visit(p, [...path, t]);
    state.set(t, 'done');
  };
  for (const t of TECHS) visit(t, []);
  const withoutPrereqs = TECHS.filter(t => {
    const d = data[t];
    return d.needsAny.length === 0 && d.needsAll.length === 0;
  });
  if (withoutPrereqs.join(',') !== STARTERS.join(',')) problems.push(`starters are ${withoutPrereqs.join(',')}, expected ${STARTERS.join(',')}`);
  // Reachability: a technology is reachable when its requirements can be met by reachable ones.
  const reach = new Set            (STARTERS);
  for (let changed = true; changed;) {
    changed = false;
    for (const t of TECHS) {
      if (reach.has(t)) continue;
      const d = data[t];
      const anyOk = d.needsAny.length === 0 || d.needsAny.some(p => reach.has(p));
      const allOk = d.needsAll.every(p => reach.has(p));
      if (anyOk && allOk) { reach.add(t); changed = true; }
    }
  }
  for (const t of TECHS) if (!reach.has(t)) problems.push(`${t} is unreachable`);
  return problems;
}

function playerRegion(world             ) {
  return regionOf(world, PLAYER);
}

// The committed region of one realm. Realms are the shared map's players: the player (PLAYER) and the rivals (2 and 3).
export function regionOf(world             , realm         ) {
  return world.realms.find(r => r.id === realm)?.state;
}

// Achievements are facts observed in committed states. A working claim is a claim of the player that a player town now
// stands on; detecting it needs both the state before and the state after the command.
export function achievementsOf(before             , after             , realm          = PLAYER)                {
  const r = regionOf(after, realm);
  if (!r) return [];
  const towns = r.base.towns;
  const out                = [];
  if (towns.some(t => t.stocks.food >= STOCKPILE_FOOD)) out.push('stockpile');
  if (r.base.routes.some(x => x.lastShipped > 0)) out.push('active-haul');
  const pre = before.claims.filter(c => c.realm === realm).map(c => c.tile);
  if (pre.some(tile => towns.some(t => t.tile === tile))) out.push('working-claim');
  if (r.civic.report.funded.length > 0) out.push('public-service');
  if (after.relations.some(x => x.stance === 'truce' && (x.a === realm || x.b === realm))) out.push('agreement');
  return out;
}

export function eraOf(technologies                       )      {
  if (technologies.includes('information-networks')) return 'information';
  if (technologies.includes('industrial-logistics')) return 'industrial';
  if (technologies.includes('commons')) return 'commonwealth';
  if (technologies.includes('guilds') || technologies.includes('civil-charter')) return 'regional';
  return 'foundations';
}

export function functioningRoute(world             )          {
  return playerRegion(world)?.base.routes.some(x => x.lastShipped > 0) ?? false;
}

// Readable blockers for the player's campaign objective: top era, a functioning route, two towns, and no rivalry with
// the player (a truce counts as an active relationship). An empty list means the objective holds now.
export function objectiveBlockers(world             , progress             )           {
  const out           = [];
  if (progress.era !== 'commonwealth'&&progress.era!=='industrial') {
    const missing = (['guilds', 'civil-charter', 'commons']                ).filter(t => !progress.technologies.includes(t));
    out.push(`Research toward the commonwealth era (missing: ${missing.join(', ')})`);
  }
  if (!functioningRoute(world)) out.push('Open a route that delivers goods');
  // A town with no people is gone: it cannot feed, ship, or hold a settlement, so it does not count.
  const towns = (playerRegion(world)?.base.towns ?? []).filter(t => t.youth + t.adults + t.elders > 0).length;
  if (towns < 2) out.push(`Found a second town (have ${towns} living)`);
  const rivalry = world.relations.some(x => x.stance === 'rivalry' && (x.a === PLAYER || x.b === PLAYER));
  const truce = world.relations.some(x => x.stance === 'truce' && (x.a === PLAYER || x.b === PLAYER));
  if (rivalry && !truce) out.push('End the rivalry with a neighbouring realm (offer a truce)');
  return out;
}

export function turnGain(world             , realm          = PLAYER)         {
  const r = regionOf(world, realm);
  if (!r) return 0;
  let gain = r.base.towns.length > 0 ? BASE_GAIN : 0;
  if (r.base.routes.some(x => x.lastShipped > 0)) gain += ROUTE_GAIN;
  return Math.min(TURN_GAIN_CAP, gain);
}

// One-time committed milestones grant knowledge immediately; recurring gains and victory settle at season end.
function settle(before             , progress             , next             , advanced         )              {
  let knowledge = progress.knowledge;
  if (advanced) knowledge = Math.min(KNOWLEDGE_MAX, knowledge + turnGain(next));
  const seen = new Set             (progress.achievements);
  for (const a of achievementsOf(before, next)) {
    if (seen.has(a)) continue;
    seen.add(a);
    knowledge = Math.min(KNOWLEDGE_MAX, knowledge + MILESTONE_GAIN);
  }
  const achievements = [...seen].sort();
  const era = eraOf(progress.technologies);
  const objective = advanced && progress.objective === 'ongoing' && era === 'commonwealth'
    && objectiveBlockers(next, {...progress, era}).length === 0 ? 'achieved' : progress.objective;
  return Object.freeze({knowledge, era, technologies: progress.technologies, achievements, objective});
}

export function prerequisiteProblem(progress             , tech            )                     {
  const d = TECH_DATA[tech];
  const have = new Set(progress.technologies);
  const achieved = new Set(progress.achievements);
  if (d.needsAny.length > 0 && !d.needsAny.some(p => have.has(p))) return `${tech} needs ${d.needsAny.join(' or ')}`;
  const missingAll = d.needsAll.filter(p => !have.has(p));
  if (missingAll.length > 0) return `${tech} needs ${missingAll.join(' and ')}`;
  if (d.achievementsAny.length > 0 && !d.achievementsAny.some(a => achieved.has(a))) {
    return `${tech} needs an observed ${d.achievementsAny.join(' or ')}`;
  }
  const missingAch = d.achievementsAll.filter(a => !achieved.has(a));
  if (missingAch.length > 0) return `${tech} needs an observed ${missingAch.join(' and ')}`;
  return undefined;
}

// The capability gates shared by every realm: a command that needs a technology the realm does not hold is refused here.
// Players and rivals use this one rule, so the same tech data decides both.
export function capabilityProblem(progress             , command               )                     {
  const have = new Set(progress.technologies);
  switch (command.type) {
    case 'set-programs': {
      for (const p of command.priorities) {
        const tech = PROGRAM_TECH[p];
        if (tech && !have.has(tech)) return `The ${p} program needs ${tech}.`;
      }
      return undefined;
    }
    case 'open-route':
      return command.load==='ore-road-timber'&&!have.has('industrial-logistics')?'Ore road provisioning needs Industrial Logistics.':undefined;
    case 'set-focus':
      return command.focus==='mine'&&!(have.has('guilds')&&have.has('commons'))
        ? 'Mining specialization needs Guilds and Commons.'
        : command.focus==='reserve-work'&&!have.has('commons')?'Guarded work needs Commons.':undefined;
    case 'resettle-town':
      return have.has('commons')&&have.has('surveying')?undefined:'Resettlement needs Commons and Surveying.';
    case 'set-food-road-reserve':
      return have.has('commons')?undefined:'Revising a food road reserve needs Commons.';
    case 'reuse-workshop-road':
      return have.has('commons')?undefined:'Recommissioning a workshop road needs Commons.';
    case 'set-tax':
      return command.band === 'high' && !have.has('civil-charter') ? 'The high tax band needs Civil Charter.' : undefined;
    case 'renew-truce':
      return have.has('civil-charter') ? undefined : 'Advance renewal needs Civil Charter.';
    case 'found-expedition':
    case 'mark-claim':
      return have.has('surveying') ? undefined : 'Player claims need Surveying.';
    default:
      return undefined;
  }
}

export const eraRules              = Object.freeze({
  initial(world             )              {
    return settle(world, {knowledge: 0, era: 'foundations', technologies: [], achievements: [], objective: 'ongoing'}, world, false);
  },

  // Player gates only. Each gate refuses a real command; nothing else in the command changes.
  canApply(state          , command               )                     {
    if(command.type==='build-tool-housing')return 'Tool-built housing is available in adaptive markets.';
    return capabilityProblem(state.progress, command);
  },

  research(state          , tech            )                    {
    const p = state.progress;
    if(tech==='information-networks'&&!consumeInformationPermit(state))return {ok:false,reason:'Information Networks requires replay-verified industry and public services.'};
    if(tech==='industrial-logistics'&&!consumeIndustrialPermit(state))
      return {ok:false,reason:'Industrial Logistics requires replay-verified committed evidence.'};
    if (p.technologies.includes(tech)) return {ok: false, reason: `${tech} is already known.`};
    const problem = prerequisiteProblem(p, tech);
    if (problem) return {ok: false, reason: problem};
    const cost = TECH_DATA[tech].cost;
    if (p.knowledge < cost) return {ok: false, reason: `${tech} costs ${cost} knowledge; you have ${p.knowledge}.`};
    const technologies = [...p.technologies, tech].sort((a, b) => TECHS.indexOf(a) - TECHS.indexOf(b));
    const era = eraOf(technologies);
    const next              = Object.freeze({
      knowledge: p.knowledge - cost, era, technologies: Object.freeze(technologies), achievements: p.achievements,
      objective: p.objective,
    });
    return {ok: true, progress: next};
  },

  observe(state          , next             , command               )              {
    return settle(state.world, state.progress, next, command.type === 'advance');
  },
});

/** Pure quote from the same rules used by the Research command. No world or knowledge is changed. */
export function quoteResearch(state          , tech            ) {
  if (!TECHS.includes(tech)) return undefined;
  const result = eraRules.research(state, tech);
  return Object.freeze({cost: TECH_DATA[tech].cost, ready: result.ok, ...(result.ok ? {} : {reason: result.reason})});
}
