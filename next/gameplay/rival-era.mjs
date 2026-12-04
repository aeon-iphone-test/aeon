// gameplay/rival-era.mts: D6 rival technology. Rivals use the player's tech data, prerequisites, achievements and capability
// gates (gameplay/era.mts). Pure integer rules: no Date, no Math.random, no I/O, no hidden grants.
//
// Shape of the decision (adapted, not copied, from a long-term-want / immediate-candidate split):
//   - A want per technology from real need: hunger, route output, frontier room, treasury, and the Commons goal.
//   - A research choice is only among technologies that are researchable now (prerequisites and observed achievements
//     met) and affordable now. A prerequisite of a wanted but locked technology inherits half of that want.
//   - Rival proposals keep the rival's bounded candidate list, drop anything the shared capability gate refuses, and rank
//     the rest with a stable order. Commands that use a capability score higher only when the need is real.
                                                                               
import {TECHS as ALL_TECHS} from '../era-contracts.mjs';
// Rivals keep their existing choice set: the paired technology is the player's private progression only.
const TECHS = ALL_TECHS.filter(t => t !== 'paired-casting'&&t !== 'freight-scheduling'&&t !== 'field-tools'&&t !== 'workbench-plans'&&t !== 'corridor-charter'&&t !== 'industrial-logistics'&&t !== 'information-networks');
                                                                                  
import {
  TECH_DATA, KNOWLEDGE_MAX, MILESTONE_GAIN, achievementsOf, turnGain, prerequisiteProblem, capabilityProblem, eraOf, regionOf,
} from './era.mjs';
import {polityRules, legal, board, landValue, CLAIM_RANGE, CLAIM_CAP} from './polity.mjs';
import {PROGRAM_COST} from './region.mjs';
import {demandOf,potentials,workersOf,FARM_PER_WORKER} from './depth.mjs';
import {depthGeography} from '../engine/depth-geography.mjs';

                               
export const RIVALS                        = Object.freeze([2, 3]                );

// Per-rival evidence the engine or the shared map keeps beside the progress. EraProgress itself is exact-keyed by the
// engine's validator, so the rival's last research and last use live here, not inside the progress.
                                
                                                                               
                                                                                                    
 

// What the shared map and the UI adapter read for one rival.
                            
                                                                                                                     
                                                                                                                 
 

                                                                                              

                             
                                                                                                                      
                                                                                      
                                                                                                                         
 

export function rivalInitial()              {
  return Object.freeze({knowledge: 0, era: 'foundations', technologies: Object.freeze([]), achievements: Object.freeze([]),
    objective: 'ongoing'})               ;
}

// The long-term want for each technology, 0 to 100, from the realm's real state. Integers only.
export function wantsOf(world             , realm            , progress             )                             {
  const r = regionOf(world, realm);
  const living = r ? r.base.towns.filter(t => t.youth + t.adults + t.elders > 0) : [];
  const hungry = living.filter(t => t.warnings.includes('hunger')).length;
  const shipping = r ? r.base.routes.some(x => x.lastShipped > 0) : false;
  const treasury = r ? r.civic.treasury : 0;
  const stability = r ? r.civic.stability : 0;
  const claims = world.claims.filter(c => c.realm === realm).length;
  const frontier = claims < CLAIM_CAP && frontierTiles(world, realm).length > 0;
  const truce = world.relations.some(x => x.stance === 'truce' && (x.a === realm || x.b === realm));
  const known = new Set(progress.technologies);
  const granaries = hungry > 0 ? 90 : stability < 40 ? 55 : 15;
  const surveying = frontier && living.length > 0 ? 60 : 10;
  const guilds = shipping ? 60 : 20;
  const civil = truce || treasury < PROGRAM_COST.granary ? 50 : 15;
  const commons = known.has('guilds') && known.has('civil-charter') ? 80 : 10;
  return Object.freeze({granaries, surveying, guilds, 'civil-charter': civil, commons, 'public-health':0});
}

// Legal claim tiles near the realm's living towns, lowest tile id first (deterministic).
function frontierTiles(world             , realm            )           {
  const r = regionOf(world, realm);
  if (!r) return [];
  const b = board(world);
  const w = b.world.width;
  const towns = r.base.towns.filter(t => t.youth + t.adults + t.elders > 0);
  const out           = [];
  for (let tile = 0; tile < b.world.width * b.world.height; tile++) {
    const x = tile % w, y = Math.floor(tile / w);
    if (!towns.some(t => Math.max(Math.abs(x - t.tile % w), Math.abs(y - Math.floor(t.tile / w))) <= CLAIM_RANGE)) continue;
    if (legal(world, realm, {type: 'mark-claim', tile}) === null) out.push(tile);
  }
  return out;
}

// Which technology a committed command used, for the per-rival evidence. Only the capability commands count.
function capabilityOf(command               )                         {
  if (command.type === 'mark-claim') return 'surveying';
  if (command.type === 'set-tax' && command.band === 'high') return 'civil-charter';
  if (command.type === 'set-programs') {
    if (command.priorities.includes('granary')) return 'granaries';
    if (command.priorities.includes('clinic')) return 'guilds';
  }
  return undefined;
}

// The research choice for a settled season. `forced` is the counterfactual seam: when given, that technology is taken if
// it is legal now, and nothing else is researched. `null` forces no research at all.
export function chooseResearch(world             , realm            , progress             , forced                    )                         {
  if (forced !== undefined) {
    if (forced === null) return undefined;
    return prerequisiteProblem(progress, forced) === undefined && progress.knowledge >= TECH_DATA[forced].cost && !progress.technologies.includes(forced)
      ? forced : undefined;
  }
  const want = wantsOf(world, realm, progress);
  let best                                               ;
  for (const tech of TECHS) {
    if (progress.technologies.includes(tech)) continue;
    if (prerequisiteProblem(progress, tech) !== undefined) continue;
    if (progress.knowledge < TECH_DATA[tech].cost) continue;
    // A prerequisite inherits half the want of each locked technology it unlocks, so the rival saves toward its goal.
    let score = want[tech];
    for (const later of TECHS) {
      if (later === tech || progress.technologies.includes(later)) continue;
      const d = TECH_DATA[later];
      if (d.needsAny.includes(tech) || d.needsAll.includes(tech)) score += Math.floor(want[later] / 2);
    }
    if (want[tech] < 20) continue;
    if (!best || score > best.score) best = {tech, score};
  }
  return best?.tech;
}

// One settled season: knowledge from the committed advance, one-time milestones, and at most one research. The public
// rule is `nextRivalResearch`; the counterfactual harness calls the same settlement with a forced choice.
export function settleRivalSeason(before             , after             , realm            , progress             ,
  forced                    )                {
  let knowledge = Math.min(KNOWLEDGE_MAX, progress.knowledge + turnGain(after, realm));
  const seen = new Set             (progress.achievements);
  for (const a of achievementsOf(before, after, realm)) {
    if (seen.has(a)) continue;
    seen.add(a);
    knowledge = Math.min(KNOWLEDGE_MAX, knowledge + MILESTONE_GAIN);
  }
  const base              = Object.freeze({...progress, knowledge, achievements: Object.freeze([...seen].sort())                 });
  const tech = chooseResearch(after, realm, base, forced);
  if (tech === undefined) return {progress: base};
  const technologies = Object.freeze([...base.technologies, tech].sort((a, b) => TECHS.indexOf(a) - TECHS.indexOf(b)))                ;
  const next              = Object.freeze({...base, knowledge: base.knowledge - TECH_DATA[tech].cost, technologies,
    era: eraOf(technologies)})               ;
  return {progress: next, learned: tech};
}

const rivalImpl             = {
  nextRivalResearch(before, after, realm, progress) {
    return settleRivalSeason(before, after, realm, progress);
  },

  gateRivalCommand(progress, command) {
    return capabilityProblem(progress, command);
  },

  chooseRivalProposals(world, realm, progress, limit, emergencyFarmPriorityFrom) {
    if (limit <= 0) return Object.freeze([]);
    const r = regionOf(world, realm);
    if (!r) return Object.freeze([]);
    const candidates                                                                                                         = [];
    // The shared D3 candidates, kept only when the realm may take them now.
    for (const p of polityRules.propose(world, realm, 8)) {
      const c=p.command;
      let score=baseScore(c);
      if(emergencyFarmPriorityFrom!==undefined && world.turn>=emergencyFarmPriorityFrom && p.motive==='food-reserve' && c.type==='set-focus' && c.focus==='food'){
        const t=r.base.towns.find(q=>q.id===c.town);
        const season=depthGeography.season(world.turn);
        if(t && t.stocks.food<demandOf(t.youth+t.adults+t.elders,season) &&
          Math.min(FARM_PER_WORKER*workersOf(t),potentials(r.base.world,depthGeography,t.tile,season).food)>0)score=80;
      }
      candidates.push({command:c,motive:p.motive,score});
    }
    const living = r.base.towns.filter(t => t.youth + t.adults + t.elders > 0);
    const hungry = living.some(t => t.warnings.includes('hunger'));
    const known = new Set(progress.technologies);
    if (hungry && known.has('granaries')) {
      candidates.push({command: {type: 'set-programs', priorities: ['granary']}, motive: 'food-reserve', score: 100});
    }
    if (known.has('guilds') && !r.civic.report.funded.includes('clinic') && living.length > 0) {
      candidates.push({command: {type: 'set-programs', priorities: ['clinic']}, motive: 'stability', score: 60});
    }
    if (known.has('civil-charter') && hungry && r.civic.treasury < PROGRAM_COST.granary) {
      candidates.push({command: {type: 'set-tax', band: 'high'}, motive: 'food-reserve', score: 70});
    }
    if (known.has('surveying') && world.claims.filter(c => c.realm === realm).length < CLAIM_CAP) {
      const tiles = frontierTiles(world, realm);
      if (tiles.length > 0) {
        const b = board(world);
        let best = tiles[0] ;
        let bestValue = landValue(b, best);
        for (const t of tiles) {
          const v = landValue(b, t);
          if (v > bestValue) { best = t; bestValue = v; }
        }
        candidates.push({command: {type: 'mark-claim', tile: best}, motive: 'productive-land', score: 75});
      }
    }
    const seen = new Set        ();
    const kept = candidates
      .filter(c => rivalRules.gateRivalCommand(progress, c.command) === undefined)
      .filter(c => legal(world, realm, c.command) === null)
      .sort((a, b) => b.score - a.score || JSON.stringify(a.command).localeCompare(JSON.stringify(b.command)));
    const out             = [];
    for (const c of kept) {
      const key = JSON.stringify(c.command);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({command: c.command, motive: c.motive});
      if (out.length === limit) break;
    }
    return Object.freeze(out);
  },
};
export const rivalRules             = Object.freeze(rivalImpl);

function baseScore(command                                           )         {
  switch (command.type) {
    case 'set-programs': return 95;
    case 'mark-claim': return 70;
    case 'found': return 65;
    case 'open-route': return 60;
    case 'offer-truce': return 50;
    case 'set-focus': return 40;
    default: return 30;
  }
}

// Records a committed rival season: the learned technology and the last capability command the rival used.
export function recordRivalEvidence(evidence               , season        , learned                        ,
  committed                          )                {
  let next                = evidence;
  if (learned) next = {...next, lastResearch: {tech: learned, season}};
  for (const command of committed) {
    const tech = capabilityOf(command);
    if (tech) next = {...next, lastUse: {tech, season, command: JSON.stringify(command)}};
  }
  return Object.freeze(next);
}

// The adapter's view of one rival. It reads the same committed state as the rules and never changes it.
export function rivalCard(world             , realm            , progress             , evidence               )            {
  const name = world.realms.find(r => r.id === realm)?.name ?? `Realm ${realm}`;
  return Object.freeze({
    id: realm, name, era: progress.era, technologies: Object.freeze([...progress.technologies])                ,
    lastResearch: evidence.lastResearch ?? null, lastUse: evidence.lastUse ?? null,
  });
}
