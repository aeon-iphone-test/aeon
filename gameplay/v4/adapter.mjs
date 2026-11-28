// Explicit V4 <-> V3 adapters. V3 rules never see the campaign; V4 validates it before any action.
// Versions are explicit: V3 states are refused by V4 rules and V4 states by V3 rules.
                                                                                                 
import {RESEARCH, SCENARIOS, TECHNOLOGIES} from '../../m5-contracts.mjs';
                                                    
import {stateV3Problem, accordConditionsMet} from '../v3/adapter.mjs';
import {ERAS, GOAL} from './balance.mjs';

export function projectV3(state         )          {
  const {campaign: _campaign, ...rest} = state;
  return Object.freeze({...rest, rulesVersion: 3         })           ;
}

export function restoreV4(state         , campaign          )          {
  return Object.freeze({...state, rulesVersion: 4         , campaign})           ;
}

// Starts a campaign on a valid V3 state: Foundation, no research, prosper.
export function attachCampaign(state         , scenario           = 'riverlands')          {
  return restoreV4(state, Object.freeze({
    scenario, era: 'foundation'         , technologies: Object.freeze([])                         , objective: 'prosper'         ,
  }));
}

export const eraIndex = (era             )         => ERAS.indexOf(era);

// Campaign-level invariants: explicit era and technology consistency, and a monotone goal.
export function campaignProblem(state         )                {
  const c = state.campaign;
  if (!c || typeof c !== 'object') return 'Missing campaign.';
  if (!(SCENARIOS                     ).includes(c.scenario)) return 'Unknown scenario.';
  if (!ERAS.includes(c.era)) return 'Unknown era.';
  if (c.objective !== 'prosper' && c.objective !== 'achieved') return 'Unknown campaign objective.';
  const seen = new Set        ();
  for (const t of c.technologies) {
    if (!(TECHNOLOGIES                     ).includes(t) || seen.has(t)) return 'Technology list is malformed.';
    seen.add(t);
    if (eraIndex(RESEARCH[t].era) > eraIndex(c.era)) return 'Technology is ahead of the era.';
  }
  const has = (era             ) => c.technologies.some(t => RESEARCH[t].era === era);
  if (eraIndex(c.era) >= 1 && !has('foundation')) return 'Agrarian needs a foundation technology.';
  if (eraIndex(c.era) >= 2) {
    if (!has('agrarian')) return 'Industrial needs an agrarian technology.';
    if (state.politics.objective !== 'achieved') return 'Industrial needs a completed Border Accord.';
  }
  const civ = state.civilizations.find(x => x.id === 'player');
  if (civ && civ.era !== c.era) return 'Civilization era must mirror the campaign era.';
  if (c.objective === 'achieved') {
    const ore = Object.values(state.network.deliveredOre).some(n => n >= GOAL.ore);
    if (c.era !== 'industrial' || !c.technologies.includes('logistics') || state.politics.objective !== 'achieved' || !ore) {
      return 'Campaign achieved without its conditions.';
    }
  }
  return null;
}

// Full V4 check: V3 state checks on the projection, then the campaign checks.
export function stateV4Problem(state         )                {
  if (state.rulesVersion !== 4) return 'Unsupported rules version.';
  const v3 = stateV3Problem(projectV3(state));
  if (v3) return v3;
  return campaignProblem(state);
}

