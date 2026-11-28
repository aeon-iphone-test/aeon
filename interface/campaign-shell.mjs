// AEON M5/M6 From Hearth to Commonwealth Shell (PortV4 adapter + contextual extension over mountPoliticsShell)

import { mountPoliticsShell } from './politics-shell.mjs';
import { CHARTER_INFO, COMPACT_MIN_TRUST, NEAR_BORDER, manhattan } from './politics-overlay.mjs';

export const CAMPAIGN_ERAS = ['foundation', 'agrarian', 'industrial'];
export const CAMPAIGN_TECHNOLOGIES = [
  'granaries',
  'surveying',
  'toolmaking',
  'civic-records',
  'logistics',
];

export const CAMPAIGN_RESEARCH = Object.freeze({
  granaries: Object.freeze({
    id: 'granaries',
    label: 'Granaries',
    knowledge: 2,
    wood: 2,
    era: 'foundation',
    effect: 'Eligible food-focused towns gain 1 food after each season.',
  }),
  surveying: Object.freeze({
    id: 'surveying',
    label: 'Surveying',
    knowledge: 2,
    wood: 1,
    era: 'foundation',
    effect: 'An uncontested new outpost refunds 1 wood.',
  }),
  toolmaking: Object.freeze({
    id: 'toolmaking',
    label: 'Toolmaking',
    knowledge: 3,
    wood: 2,
    era: 'agrarian',
    effect: 'An industry town spends 1 ore and 1 wood to make 1 extra tool if stock is below 4.',
  }),
  'civic-records': Object.freeze({
    id: 'civic-records',
    label: 'Civic Records',
    knowledge: 3,
    wood: 1,
    era: 'agrarian',
    effect: 'A compact opened after an outpost has been claimed refunds 1 knowledge.',
  }),
  logistics: Object.freeze({
    id: 'logistics',
    label: 'Logistics',
    knowledge: 4,
    wood: 2,
    era: 'industrial',
    effect: 'A successful domestic shipment refunds 1 wood per origin and season.',
  }),
});

const ERA_SHORT = {
  foundation: 'Fnd',
  agrarian: 'Agr',
  industrial: 'Ind',
};

const SCENARIO_LABEL = {
  riverlands: 'Riverlands',
  uplands: 'Uplands',
};

function capitalize(word) {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : '';
}

function maxDeliveredOre(state) {
  const vals = Object.values(state.network?.deliveredOre || {}).filter((n) => typeof n === 'number');
  return vals.length > 0 ? Math.max(...vals) : 0;
}

/**
 * Pure UI-only assessment of researching a given technology from an acting town.
 */
export function getResearchAssessment(state, technology, townId) {
  const info = CAMPAIGN_RESEARCH[technology] || CAMPAIGN_RESEARCH.granaries;
  const c = state.campaign;
  const unlocked = c.technologies.includes(info.id);
  const eraIdx = CAMPAIGN_ERAS.indexOf(c.era);
  const reqIdx = CAMPAIGN_ERAS.indexOf(info.era);
  const eraUnlocked = eraIdx >= reqIdx;
  const town = state.settlements.find((s) => s.id === townId) || null;
  const hasWood = Boolean(town && town.stock.wood >= info.wood);
  const hasKnowledge = Boolean(town && town.stock.knowledge >= info.knowledge);

  let status = 'available';
  let statusText = `${info.knowledge}K, ${info.wood}W (${capitalize(info.era)})`;
  if (unlocked) {
    status = 'unlocked';
    statusText = 'Researched ✓';
  } else if (!eraUnlocked) {
    status = 'locked';
    statusText = `Requires ${capitalize(info.era)} era (${info.knowledge}K, ${info.wood}W)`;
  }

  return {
    info,
    unlocked,
    eraUnlocked,
    hasWood,
    hasKnowledge,
    status,
    statusText,
  };
}

/**
 * Pure UI-only summary of the next Era transition requirements & live progress.
 */
export function getEraGateSummary(state, townId) {
  const c = state.campaign;
  const town = state.settlements.find((s) => s.id === townId) || state.settlements[0] || null;
  const totalPop = state.settlements.reduce((sum, s) => sum + s.population, 0);
  const maxOre = maxDeliveredOre(state);

  if (c.era === 'foundation') {
    const hasEraTech = c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'foundation');
    const hasTownsPop = state.settlements.length >= 2 && totalPop >= 8;
    const hasFee = Boolean(town && town.stock.knowledge >= 1);
    return {
      nextEra: 'agrarian',
      buttonLabel: '→ Agrarian (1K)',
      checks: [
        { label: `Foundation tech`, met: hasEraTech },
        { label: `${state.settlements.length}/2 towns · ${totalPop}/8 pop`, met: hasTownsPop },
        { label: `1K at ${town ? town.name : 'town'}`, met: hasFee },
      ],
      summary: `Agrarian needs: 1 Foundation tech (${hasEraTech ? '✓' : '0/1'}) · ≥2 towns & ≥8 pop (${state.settlements.length}t, ${totalPop}p) · 1 Knowledge at acting town.`,
    };
  }

  if (c.era === 'agrarian') {
    const hasEraTech = c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'agrarian');
    const hasAccord = state.politics.objective === 'achieved';
    const hasOre = maxOre >= 4;
    const hasTools = Boolean(town && town.stock.tools >= 2);
    return {
      nextEra: 'industrial',
      buttonLabel: '→ Industrial (2T)',
      checks: [
        { label: `Agrarian tech`, met: hasEraTech },
        { label: `Border Accord`, met: hasAccord },
        { label: `Ore ${maxOre}/4`, met: hasOre },
        { label: `2T at ${town ? town.name : 'town'}`, met: hasTools },
      ],
      summary: `Industrial needs: 1 Agrarian tech (${hasEraTech ? '✓' : '0/1'}) · Border Accord (${hasAccord ? '✓' : 'pending'}) · Delivered ore ${maxOre}/4 · spend 2 Tools at acting town.`,
    };
  }

  return {
    nextEra: null,
    buttonLabel: 'Industrial ✓',
    checks: [],
    summary: 'Final Industrial era reached. Complete all Commonwealth goals below.',
  };
}

/**
 * Pure UI-only checklist for the M5 Commonwealth campaign goal.
 */
export function getCampaignGoalSummary(state) {
  const c = state.campaign;
  const maxOre = maxDeliveredOre(state);
  const wellStockedTown = state.settlements.some((s) => s.stock.food >= 6 && s.stock.tools >= 2);
  const items = [
    { key: 'era', label: 'Industrial', met: c.era === 'industrial' },
    { key: 'logistics', label: 'Logistics', met: c.technologies.includes('logistics') },
    { key: 'accord', label: 'Accord', met: state.politics.objective === 'achieved' },
    { key: 'ore', label: `Ore ${maxOre}/4`, met: maxOre >= 4 },
    { key: 'reserves', label: 'Town 6F/2T', met: wellStockedTown },
  ];
  return {
    achieved: c.objective === 'achieved',
    maxOre,
    items,
  };
}

const MAX_LINK_DIST = 8;

function isBuildableLand(tile, state) {
  if (!tile) return false;
  if (tile.terrain !== 'plain' && tile.terrain !== 'forest' && tile.terrain !== 'hill') return false;
  if (tile.id === state.politics.neighborTile) return false;
  if (state.settlements.some((s) => s.tile === tile.id)) return false;
  if (state.politics.claims.some((c) => c.tile === tile.id)) return false;
  return true;
}

function findFirstTownSite(state) {
  const nTile = state.tiles[state.politics.neighborTile];
  let best = null;
  let bestScore = -Infinity;
  for (const tile of state.tiles) {
    if (!isBuildableLand(tile, state)) continue;
    const distN = nTile ? manhattan(tile, nTile) : 5;
    const rangeBonus = distN >= 4 && distN <= MAX_LINK_DIST ? 40 : distN <= MAX_LINK_DIST ? 20 : 0;
    const terrainBonus = tile.terrain === 'plain' ? 24 : tile.terrain === 'forest' ? 16 : 8;
    const score = rangeBonus + terrainBonus + tile.fertility;
    if (score > bestScore) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}

function findSecondTownSite(state, firstTown) {
  const t0 = state.tiles[firstTown.tile];
  const nTile = state.tiles[state.politics.neighborTile];
  let best = null;
  let bestScore = -Infinity;
  for (const tile of state.tiles) {
    if (!isBuildableLand(tile, state)) continue;
    const dist0 = manhattan(t0, tile);
    if (dist0 < 2 || dist0 > MAX_LINK_DIST) continue;
    const distN = nTile ? manhattan(tile, nTile) : 5;
    const terrainBonus = tile.terrain === 'hill' ? 50 : tile.terrain === 'forest' ? 24 : 18;
    const distBonus = dist0 >= 3 && dist0 <= 7 ? 20 : 8;
    const safeBorderBonus = distN > NEAR_BORDER ? 10 : 0;
    const score = terrainBonus + distBonus + safeBorderBonus + tile.fertility * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}

function findOutpostClaimCandidate(state, woodCost) {
  const nTile = state.tiles[state.politics.neighborTile];
  const eligibleTowns = state.settlements.filter((s) => s.stock.wood >= woodCost);
  if (eligibleTowns.length === 0) return null;

  let best = null;
  let bestScore = -Infinity;
  for (const town of eligibleTowns) {
    const tTown = state.tiles[town.tile];
    for (const tile of state.tiles) {
      if (!isBuildableLand(tile, state) || tile.owner !== null) continue;
      const distTown = manhattan(tTown, tile);
      if (distTown !== 2 && distTown !== 3) continue;
      const distN = nTile ? manhattan(tile, nTile) : 5;
      const uncontested = distN > NEAR_BORDER;
      if (!uncontested && state.politics.trust <= 0) continue;
      const score = (uncontested ? 100 : 0) + (distTown === 2 ? 10 : 5) + tile.fertility * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = { town, tile, uncontested, distN };
      }
    }
  }
  return best;
}

function findOreLinkCandidate(state) {
  let best = null;
  let bestScore = -Infinity;
  for (const from of state.settlements) {
    const tFrom = state.tiles[from.tile];
    for (const to of state.settlements) {
      if (to.id === from.id) continue;
      if (state.network.roads.some((r) => r.from === from.id && r.to === to.id)) continue;
      const dist = manhattan(tFrom, state.tiles[to.tile]);
      if (dist > MAX_LINK_DIST) continue;
      const hillBonus = tFrom && tFrom.terrain === 'hill' ? 40 : 0;
      const oreBonus = from.stock.ore * 10;
      const score = hillBonus + oreBonus + (MAX_LINK_DIST - dist);
      if (score > bestScore) {
        bestScore = score;
        best = { from, to, dist };
      }
    }
  }
  return best;
}

function findAffordableResearch(state) {
  const c = state.campaign;
  const order =
    c.era === 'foundation'
      ? ['granaries', 'surveying']
      : c.era === 'agrarian'
        ? ['toolmaking', 'civic-records', 'granaries', 'surveying']
        : ['logistics', 'toolmaking', 'civic-records', 'granaries', 'surveying'];

  for (const techId of order) {
    if (c.technologies.includes(techId)) continue;
    const info = CAMPAIGN_RESEARCH[techId];
    const town = state.settlements.find(
      (s) => s.stock.knowledge >= info.knowledge && s.stock.wood >= info.wood
    );
    if (town) return { town, info };
  }
  return null;
}

/**
 * Pure M6/M7 contextual next-step pointer resolver from StateV4 (read-only; never mutates state).
 * Optionally accepts pure advisor callbacks (`foodOutlook`, `routeStatus`, `campaignBlockers`).
 */
export function getNextCampaignStep(state, advisor = null) {
  const c = state.campaign;
  const p = state.politics;
  const charter = CHARTER_INFO[p.charter] || CHARTER_INFO.council;
  const nTile = state.tiles[p.neighborTile];
  const maxOre = maxDeliveredOre(state);
  const totalPop = state.settlements.reduce((sum, s) => sum + s.population, 0);

  if (c.objective === 'achieved') {
    return {
      gate: 'achieved',
      tone: 'ok',
      label: 'Commonwealth won · Ledger',
      detail: 'Campaign objective achieved. Open the Ledger to review final summary.',
      target: { kind: 'ledger' },
    };
  }

  // Early warning: prefer authoritative advisor foodOutlook when injected by root app
  if (advisor && typeof advisor.foodOutlook === 'function') {
    const outlooks = advisor.foodOutlook(state) || [];
    const flagged = outlooks.find((o) => {
      if (o.status !== 'short' && o.status !== 'tight') return false;
      const town = state.settlements.find((s) => s.id === o.town);
      return Boolean(town && town.priority !== 'food');
    });
    if (flagged) {
      const town = state.settlements.find((s) => s.id === flagged.town);
      if (town) {
        return {
          gate: 'food-reserve',
          tone: flagged.status === 'short' ? 'danger' : 'warn',
          label: `Est. food ${flagged.status}: ${town.name}`,
          detail: `Est. next season at ${town.name}: +${flagged.produced} / −${flagged.demand} → ${flagged.projected} food (${flagged.status}). Switch to Food priority.`,
          target: {
            kind: 'tile',
            tileId: town.tile,
            tab: 'priority',
            focusTestId: 'priority-food',
          },
        };
      }
    }
  }

  // Fallback early warning: town at or below next-season food demand and not prioritizing food
  const lowFoodTown = state.settlements.find(
    (s) => s.stock.food <= s.population && s.priority !== 'food'
  );
  if (lowFoodTown) {
    return {
      gate: 'food-reserve',
      tone: 'danger',
      label: `Food low: ${lowFoodTown.name}`,
      detail: `${lowFoodTown.name} has ${lowFoodTown.stock.food} food for ${lowFoodTown.population} pop. Switch to Food priority.`,
      target: {
        kind: 'tile',
        tileId: lowFoodTown.tile,
        tab: 'priority',
        focusTestId: 'priority-food',
      },
    };
  }

  if (state.settlements.length === 0) {
    const site = findFirstTownSite(state);
    if (site) {
      return {
        gate: 'found',
        tone: 'info',
        label: 'Found 1st town',
        detail: `Select fertile land at (${site.x}, ${site.y}) to found your first settlement.`,
        target: {
          kind: 'tile',
          tileId: site.id,
          tab: 'found',
          focusTestId: 'found-name-input',
        },
      };
    }
  }

  if (c.era === 'foundation') {
    const hasFoundTech = c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'foundation');
    const feeTown = state.settlements.find((s) => s.stock.knowledge >= 1);
    if (hasFoundTech && state.settlements.length >= 2 && totalPop >= 8 && feeTown) {
      return {
        gate: 'advance-era',
        tone: 'ok',
        label: 'Advance → Agrarian',
        detail: `${feeTown.name} meets all Agrarian Era requirements (1 Knowledge).`,
        target: {
          kind: 'campaign',
          tab: 'era',
          townId: feeTown.id,
          focusTestId: 'campaign-advance-era-btn',
        },
      };
    }
  } else if (c.era === 'agrarian') {
    const hasAgrTech = c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'agrarian');
    const toolTown = state.settlements.find((s) => s.stock.tools >= 2);
    if (hasAgrTech && p.objective === 'achieved' && maxOre >= 4 && toolTown) {
      return {
        gate: 'advance-era',
        tone: 'ok',
        label: 'Advance → Industrial',
        detail: `${toolTown.name} meets all Industrial Era requirements (2 Tools).`,
        target: {
          kind: 'campaign',
          tab: 'era',
          townId: toolTown.id,
          focusTestId: 'campaign-advance-era-btn',
        },
      };
    }
  }

  const affordableTech = findAffordableResearch(state);
  if (affordableTech) {
    return {
      gate: 'research',
      tone: 'ok',
      label: `Research ${affordableTech.info.label}`,
      detail: `${affordableTech.town.name} can research ${affordableTech.info.label} (${affordableTech.info.knowledge}K, ${affordableTech.info.wood}W).`,
      target: {
        kind: 'campaign',
        tab: 'research',
        townId: affordableTech.town.id,
        technology: affordableTech.info.id,
        focusTestId: 'campaign-research-btn',
      },
    };
  }

  if (state.settlements.length === 1) {
    const site = findSecondTownSite(state, state.settlements[0]);
    if (site) {
      return {
        gate: 'found',
        tone: 'info',
        label: 'Found 2nd town',
        detail: `Found a second town at (${site.x}, ${site.y}) within supply-line range.`,
        target: {
          kind: 'tile',
          tileId: site.id,
          tab: 'found',
          focusTestId: 'found-name-input',
        },
      };
    }
  }

  if (state.settlements.length >= 2 && state.network.roads.length === 0) {
    const link = findOreLinkCandidate(state);
    if (link) {
      return {
        gate: 'supply-line',
        tone: 'info',
        label: `Link ore: ${link.from.name}`,
        detail: `Connect ${link.from.name} → ${link.to.name} shipping Ore (3 Wood, 1 Tool).`,
        target: {
          kind: 'tile',
          tileId: link.from.tile,
          tab: 'supply',
          roadOriginId: link.from.id,
          roadDestId: link.to.id,
          roadResource: 'ore',
          focusTestId: 'road-connect-btn',
        },
      };
    }
  }

  if (p.claims.length === 0) {
    const claim = findOutpostClaimCandidate(state, charter.claimWoodCost);
    if (claim) {
      return {
        gate: 'claim-outpost',
        tone: claim.uncontested ? 'info' : 'warn',
        label: claim.uncontested ? 'Claim safe outpost' : 'Claim outpost',
        detail: `${claim.town.name} can claim (${claim.tile.x}, ${claim.tile.y}) for ${charter.claimWoodCost} Wood.`,
        target: {
          kind: 'tile',
          tileId: claim.tile.id,
          tab: 'claim',
          claimTownId: claim.town.id,
          focusTestId: 'claim-submit-btn',
        },
      };
    }
  }

  if (p.objective !== 'achieved' && nTile) {
    const inRangeTowns = state.settlements.filter(
      (s) => manhattan(state.tiles[s.tile], nTile) <= MAX_LINK_DIST
    );

    if (p.compact === 'open' && p.tradedFood < 4) {
      const trader = inRangeTowns.find((s) => s.stock.food - 2 >= s.population);
      if (trader) {
        return {
          gate: 'accord',
          tone: 'ok',
          label: `Trade 2F→1O (${p.tradedFood}/4)`,
          detail: `${trader.name} has surplus food to trade with ${p.neighborName}.`,
          target: {
            kind: 'neighbor',
            tab: 'diplomacy',
            townId: trader.id,
            focusTestId: 'diplomacy-trade-btn',
          },
        };
      }
    }

    if (p.trust >= COMPACT_MIN_TRUST && p.compact === 'none') {
      const signer = inRangeTowns.find((s) => s.stock.knowledge >= 1);
      if (signer) {
        return {
          gate: 'accord',
          tone: 'ok',
          label: 'Open Compact (1K)',
          detail: `${signer.name} can open the Compact with ${p.neighborName}.`,
          target: {
            kind: 'neighbor',
            tab: 'diplomacy',
            townId: signer.id,
            focusTestId: 'diplomacy-compact-btn',
          },
        };
      }
    }

    if (p.trust < COMPACT_MIN_TRUST) {
      const donor = inRangeTowns.find((s) => s.stock.food - charter.aidFoodCost >= s.population);
      if (donor) {
        return {
          gate: 'accord',
          tone: 'info',
          label: `Aid Bracken (T${p.trust}/3)`,
          detail: `${donor.name} can send ${charter.aidFoodCost} food aid to raise trust with ${p.neighborName}.`,
          target: {
            kind: 'neighbor',
            tab: 'diplomacy',
            townId: donor.id,
            focusTestId: 'diplomacy-aid-btn',
          },
        };
      }
    }
  }

  const needsKnowledge =
    (c.era === 'foundation' && !c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'foundation')) ||
    (c.era === 'agrarian' && !c.technologies.some((t) => CAMPAIGN_RESEARCH[t]?.era === 'agrarian')) ||
    (c.era === 'industrial' && !c.technologies.includes('logistics')) ||
    (p.trust >= COMPACT_MIN_TRUST && p.compact === 'none');

  if (needsKnowledge && !state.settlements.some((s) => s.priority === 'knowledge')) {
    const scholarTown = state.settlements.find((s) => s.stock.food >= s.population + 2);
    if (scholarTown) {
      return {
        gate: 'priority',
        tone: 'info',
        label: `Knowledge: ${scholarTown.name}`,
        detail: `Set ${scholarTown.name} to Knowledge priority to unlock research or compact.`,
        target: {
          kind: 'tile',
          tileId: scholarTown.tile,
          tab: 'priority',
          focusTestId: 'priority-knowledge',
        },
      };
    }
  }

  if (maxOre < 4 || (c.era === 'industrial' && !state.settlements.some((s) => s.stock.tools >= 2))) {
    const roadOriginIds = new Set(state.network.roads.map((r) => r.from));
    const oreTown =
      state.settlements.find(
        (s) => roadOriginIds.has(s.id) && s.stock.food >= s.population + 2 && s.priority !== 'industry'
      ) ||
      state.settlements.find(
        (s) => s.stock.food >= s.population + 2 && s.priority !== 'industry' && s.priority !== 'knowledge'
      );
    if (oreTown) {
      return {
        gate: 'priority',
        tone: 'info',
        label: `Industry: ${oreTown.name}`,
        detail: `Set ${oreTown.name} to Industry priority to produce ore or tools.`,
        target: {
          kind: 'tile',
          tileId: oreTown.tile,
          tab: 'priority',
          focusTestId: 'priority-industry',
        },
      };
    }
  }

  return {
    gate: 'advance',
    tone: 'info',
    label: 'Advance Season',
    detail: 'All immediate gates checked. Advance to the next season.',
    target: { kind: 'advance', focusTestId: 'advance-btn' },
  };
}

/**
 * Mount the AEON M5/M6/M7 From Hearth to Commonwealth shell onto a DOM container.
 * Reuses mountPoliticsShell via explicit optional extension (zero cloned shell, zero V3 default change).
 *
 * @param {HTMLElement} root
 * @param {import('../m5-contracts.mts').PortV4} port
 * @param {{ mode?: 'live' | 'mock', mockLabel?: string, showGuide?: boolean, advisor?: { foodOutlook?: Function, routeStatus?: Function, campaignBlockers?: Function } }} [options]
 */
export function mountCampaignShell(root, port, options = {}) {
  if (!root) throw new Error('mountCampaignShell requires a root element.');
  if (
    !port ||
    typeof port.getState !== 'function' ||
    typeof port.dispatch !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountCampaignShell requires a valid PortV4 implementation.');
  }

  const initial = port.getState();
  if (!initial || initial.rulesVersion !== 4 || !initial.campaign || !initial.politics || !initial.network) {
    throw new Error('mountCampaignShell requires a StateV4 (rulesVersion === 4 with campaign, politics, and network).');
  }

  const advisor = options.advisor || null;
  let campaignTab = 'research'; // 'research' | 'era'
  let draftTownId = initial.settlements[0]?.id || '';
  let draftTech = 'granaries';
  let dockBtn = null;
  let dockShortSpan = null;
  let dockLongSpan = null;

  function pickDefaultTown(state, selectedTileId) {
    if (selectedTileId !== null) {
      const onTile = state.settlements.find((s) => s.tile === selectedTileId);
      if (onTile) return onTile.id;
    }
    if (state.settlements.some((s) => s.id === draftTownId)) return draftTownId;
    return state.settlements[0]?.id || '';
  }

  function pickDefaultTech(state) {
    if (CAMPAIGN_RESEARCH[draftTech] && !state.campaign.technologies.includes(draftTech)) {
      return draftTech;
    }
    const eraIdx = CAMPAIGN_ERAS.indexOf(state.campaign.era);
    const nextAvailable = CAMPAIGN_TECHNOLOGIES.find(
      (t) => !state.campaign.technologies.includes(t) && CAMPAIGN_ERAS.indexOf(CAMPAIGN_RESEARCH[t].era) <= eraIdx
    );
    return nextAvailable || draftTech || 'granaries';
  }

  function navigateToNextStep(api) {
    const step = getNextCampaignStep(api.getState(), advisor);
    const t = step.target;
    api.announce(step.detail, false);
    if (t.kind === 'ledger') {
      api.setOverlay('secondary', true);
    } else if (t.kind === 'tile') {
      api.openTileAction(t.tileId, t);
    } else if (t.kind === 'neighbor') {
      api.openNeighborAction(t);
    } else if (t.kind === 'campaign') {
      campaignTab = t.tab === 'era' ? 'era' : 'research';
      if (t.townId) draftTownId = t.townId;
      if (t.technology) draftTech = t.technology;
      api.setOverlay('extension', !t.focusTestId);
      if (t.focusTestId) api.focusControlByTestId(t.focusTestId);
    } else if (t.kind === 'advance') {
      api.focusControlByTestId(t.focusTestId || 'advance-btn');
    }
    return step;
  }

  const extension = {
    rulesVersion: 4,
    shellClass: 'aeon-campaign-shell',
    defaultMockLabel: 'M5 mock fixture preview',
    invalidStateMessage:
      'mountCampaignShell requires a StateV4 (rulesVersion === 4 with campaign, politics, and network).',
    validateState(s) {
      return Boolean(s && s.campaign && typeof s.campaign.era === 'string' && Array.isArray(s.campaign.technologies));
    },
    mockNoticeText(label) {
      return `${label}: runs on the typed M5 contract fixture (StateV4 / PortV4) and is not the integrated V4 engine or gameplay rules.`;
    },
    createDockControl(api) {
      dockBtn = api.createEl('button', {
        type: 'button',
        class: 'aeon-btn aeon-campaign-dock-btn',
        'data-testid': 'open-campaign-btn',
        'aria-label': 'Open Research and Era panel',
        'aria-expanded': 'false',
        title: 'Research & Era Progression (T)',
      });
      dockShortSpan = api.createEl('span', { class: 'aeon-campaign-dock-short' }, 'Fnd');
      dockLongSpan = api.createEl('span', { class: 'aeon-campaign-dock-long' }, 'Era · Tech');
      dockBtn.append(dockShortSpan, dockLongSpan);
      dockBtn.addEventListener('click', () => {
        const isOpen = api.getActiveOverlay() === 'extension';
        if (isOpen) {
          api.closeOverlay();
        } else {
          draftTownId = pickDefaultTown(api.getState(), api.getSelectedTileId());
          draftTech = pickDefaultTech(api.getState());
          api.setOverlay('extension', true);
        }
      });
      return dockBtn;
    },
    syncHud(state, { advanceBtn, api }) {
      const c = state.campaign;
      const eraShort = ERA_SHORT[c.era] || 'Fnd';
      const eraLabel = capitalize(c.era);
      if (dockBtn && dockShortSpan && dockLongSpan) {
        dockShortSpan.textContent = eraShort;
        dockLongSpan.textContent = `${eraLabel} · ${c.technologies.length}/5`;
        dockBtn.setAttribute('aria-expanded', api.getActiveOverlay() === 'extension' ? 'true' : 'false');
        dockBtn.setAttribute(
          'aria-label',
          `Research and Era panel: ${eraLabel} era, ${c.technologies.length} of 5 technologies`
        );
      }
      // Keep Advance Season button crisp without crowding 320px/390px portrait docks
      if (advanceBtn) {
        const isNarrow = typeof window !== 'undefined' && window.innerWidth < 460;
        advanceBtn.textContent = isNarrow ? 'Advance' : 'Advance Season';
      }
    },
    computeAlert(state, baseAlert, api) {
      if (state.campaign.objective === 'achieved') {
        return {
          label: 'Commonwealth!',
          severity: 'ok',
          action: () => {
            campaignTab = 'era';
            api.setOverlay('extension', true);
          },
        };
      }
      if (baseAlert && (baseAlert.severity === 'danger' || baseAlert.severity === 'warn')) {
        return baseAlert;
      }
      const c = state.campaign;
      const eraShort = capitalize(c.era);
      return {
        label: `${eraShort} · ${c.technologies.length}/5 Tech`,
        severity: c.era === 'industrial' ? 'ok' : 'info',
        action: () => {
          draftTownId = pickDefaultTown(state, api.getSelectedTileId());
          draftTech = pickDefaultTech(state);
          api.setOverlay('extension', true);
        },
      };
    },
    renderGuideContent(containerEl, state, api) {
      const step = getNextCampaignStep(state, advisor);
      const btn = api.createEl('button', {
        type: 'button',
        class: 'aeon-btn aeon-next-step-btn',
        'data-testid': 'next-step-btn',
        'data-gate': step.gate,
        'data-tone': step.tone,
        'aria-label': `Next step: ${step.detail}`,
        title: `${step.detail} (G)`,
      });
      btn.append(
        api.createEl('span', { class: 'aeon-next-step-label' }, `Next: ${step.label}`),
        api.createEl('span', { class: 'aeon-next-step-arrow', 'aria-hidden': 'true' }, '→')
      );
      btn.addEventListener('click', () => {
        navigateToNextStep(api);
      });
      containerEl.appendChild(btn);
    },
    renderSettlementForecast(settlement, state, api) {
      if (!advisor || typeof advisor.foodOutlook !== 'function') return null;
      const outlooks = advisor.foodOutlook(state) || [];
      const row = outlooks.find((o) => o.town === settlement.id);
      if (!row || (row.status !== 'tight' && row.status !== 'short')) return null;
      const tag = row.status === 'short' ? 'Shortage risk' : 'Tight reserve';
      return api.createEl(
        'p',
        {
          class: 'aeon-forecast-banner',
          'data-testid': 'settlement-food-forecast',
          'data-status': row.status,
        },
        `Est. next season: +${row.produced} / −${row.demand} → ${row.projected} Food (${tag})`
      );
    },
    getRoadStatusOverride(road, state) {
      if (!advisor || typeof advisor.routeStatus !== 'function') return null;
      const rows = advisor.routeStatus(state) || [];
      const match = rows.find((r) => r.road === road.id);
      if (!match) return null;
      const open = match.state === 'dispatching';
      return {
        status: open ? 'open' : 'blocked',
        label: open ? 'Open' : 'Blocked',
        rationale: `Est.: ${match.reason}.`,
      };
    },
    describeEvent(ev, state) {
      if (ev.kind === 'technology') {
        const info = CAMPAIGN_RESEARCH[ev.technology];
        const town = state.settlements.find((s) => s.id === ev.town);
        return `Researched ${info ? info.label : ev.technology} (${town ? town.name : ev.town}).`;
      }
      if (ev.kind === 'era') {
        const town = state.settlements.find((s) => s.id === ev.town);
        return `Entered ${capitalize(ev.era)} Era (${town ? town.name : ev.town})!`;
      }
      if (ev.kind === 'campaign-achieved') {
        const town = state.settlements.find((s) => s.id === ev.town);
        return `Commonwealth achieved (${town ? town.name : ev.town})!`;
      }
      return null;
    },
    onEvent(ev, state, text) {
      if (ev.kind === 'campaign-achieved') {
        const town = state.settlements.find((s) => s.id === ev.town);
        return {
          feedback: { text, tone: 'success' },
          callout: town ? { tileId: town.tile, text: 'Commonwealth!', tone: 'success' } : null,
        };
      }
      if (ev.kind === 'era') {
        const town = state.settlements.find((s) => s.id === ev.town);
        return {
          feedback: { text, tone: 'success' },
          callout: town ? { tileId: town.tile, text: `${capitalize(ev.era)} Era!`, tone: 'success' } : null,
        };
      }
      if (ev.kind === 'technology') {
        const info = CAMPAIGN_RESEARCH[ev.technology];
        const town = state.settlements.find((s) => s.id === ev.town);
        return {
          feedback: { text, tone: 'success' },
          callout: town ? { tileId: town.tile, text: info ? info.label : ev.technology, tone: 'success' } : null,
        };
      }
      return null;
    },
    onKeyDown(e, api) {
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        navigateToNextStep(api);
        return true;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        if (api.getActiveOverlay() === 'extension') {
          api.closeOverlay();
        } else {
          draftTownId = pickDefaultTown(api.getState(), api.getSelectedTileId());
          draftTech = pickDefaultTech(api.getState());
          api.setOverlay('extension', true);
        }
        return true;
      }
      return false;
    },
    renderOverlay(sheetEl, api, focusControl) {
      const prevActive =
        typeof document !== 'undefined' && sheetEl.contains(document.activeElement)
          ? document.activeElement.getAttribute('data-testid')
          : null;
      const restoreInner = () => {
        if (focusControl || !prevActive || sheetEl.hidden) return;
        const same = sheetEl.querySelector(`[data-testid="${prevActive}"]`);
        if (same && typeof same.focus === 'function') same.focus();
      };

      const state = api.getState();
      const c = state.campaign;
      const scen = SCENARIO_LABEL[c.scenario] || capitalize(c.scenario);
      draftTownId = pickDefaultTown(state, null);
      if (!CAMPAIGN_RESEARCH[draftTech]) draftTech = 'granaries';

      sheetEl.hidden = false;
      sheetEl.setAttribute('aria-label', 'Research, era progression, and campaign goal');
      sheetEl.innerHTML = '';

      // Header
      const header = api.createEl('div', { class: 'aeon-sheet-header' });
      const titles = api.createEl('div', { class: 'aeon-sheet-titles' });
      const titleEl = api.createEl(
        'h2',
        { class: 'aeon-sheet-title', 'data-testid': 'campaign-sheet-title' },
        `${capitalize(c.era)} Era`
      );
      const statusRow = api.createEl('div', { class: 'aeon-road-status-row' });
      statusRow.append(
        api.createEl(
          'span',
          { class: 'aeon-era-badge', 'data-testid': 'campaign-era-badge', 'data-era': c.era },
          c.era
        ),
        api.createEl(
          'span',
          { 'data-testid': 'campaign-meta-text' },
          `${scen} · Tech ${c.technologies.length}/5 · ${c.objective === 'achieved' ? 'Commonwealth ✓' : 'Prosper'}`
        )
      );
      titles.append(titleEl, statusRow);

      const closeBtn = api.createEl(
        'button',
        {
          type: 'button',
          class: 'aeon-btn aeon-btn-icon',
          'data-testid': 'close-sheet-btn',
          'aria-label': 'Close research and era panel',
          title: 'Close (Escape)',
        },
        '×'
      );
      closeBtn.addEventListener('click', () => {
        api.closeOverlay();
      });
      header.append(titles, closeBtn);
      sheetEl.appendChild(header);

      // Compact 2-tab switcher: Research | Era & Goal
      const tabs = api.createEl('div', {
        class: 'aeon-sheet-tabs',
        role: 'tablist',
        'aria-label': 'Campaign sections',
      });
      const resTabBtn = api.createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-btn aeon-tab-btn',
          'data-testid': 'tab-research',
          'aria-selected': campaignTab === 'research' ? 'true' : 'false',
        },
        `Research (${c.technologies.length}/5)`
      );
      const eraTabBtn = api.createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-btn aeon-tab-btn',
          'data-testid': 'tab-era',
          'aria-selected': campaignTab === 'era' ? 'true' : 'false',
        },
        'Era & Goal'
      );
      resTabBtn.addEventListener('click', () => {
        campaignTab = 'research';
        api.clearInlineError();
        extension.renderOverlay(sheetEl, api, false);
      });
      eraTabBtn.addEventListener('click', () => {
        campaignTab = 'era';
        api.clearInlineError();
        extension.renderOverlay(sheetEl, api, true);
      });
      tabs.append(resTabBtn, eraTabBtn);
      sheetEl.appendChild(tabs);

      const err = api.getInlineError();

      if (state.settlements.length === 0) {
        sheetEl.appendChild(
          api.createEl('p', { class: 'aeon-water-note' }, 'Found a settlement first to research technologies or advance eras.')
        );
        if (focusControl) closeBtn.focus();
        else restoreInner();
        return;
      }

      if (campaignTab === 'research') {
        const assess = getResearchAssessment(state, draftTech, draftTownId);
        const form = api.createEl('form', { class: 'aeon-campaign-form', 'data-testid': 'research-form' });
        const selectRow = api.createEl('div', { class: 'aeon-campaign-select-row' });

        const townSelect = api.createEl('select', {
          class: 'aeon-select',
          'data-testid': 'campaign-town-select',
          'aria-label': 'Acting town for research',
        });
        for (const s of state.settlements) {
          const opt = api.createEl('option', { value: s.id }, `${s.name} · K${s.stock.knowledge} W${s.stock.wood}`);
          if (s.id === draftTownId) opt.selected = true;
          townSelect.appendChild(opt);
        }
        townSelect.addEventListener('change', () => {
          draftTownId = townSelect.value;
          api.clearInlineError();
          extension.renderOverlay(sheetEl, api, false);
        });

        const techSelect = api.createEl('select', {
          class: 'aeon-select',
          'data-testid': 'campaign-tech-select',
          'aria-label': 'Technology to research',
        });
        for (const tId of CAMPAIGN_TECHNOLOGIES) {
          const info = CAMPAIGN_RESEARCH[tId];
          const done = c.technologies.includes(tId);
          const tag = done ? ' ✓' : ` · ${info.knowledge}K ${info.wood}W (${ERA_SHORT[info.era]})`;
          const opt = api.createEl('option', { value: tId }, `${info.label}${tag}`);
          if (tId === draftTech) opt.selected = true;
          techSelect.appendChild(opt);
        }
        techSelect.addEventListener('change', () => {
          draftTech = techSelect.value;
          api.clearInlineError();
          extension.renderOverlay(sheetEl, api, false);
        });

        selectRow.append(townSelect, techSelect);

        const effectCard = api.createEl('p', {
          class: 'aeon-tech-effect-card',
          'data-testid': 'campaign-tech-effect',
          'data-status': assess.status,
        });
        const lead = document.createElement('strong');
        lead.textContent = `${assess.info.label} (${assess.statusText}): `;
        effectCard.append(lead, document.createTextNode(assess.info.effect));

        const researchBtn = api.createEl(
          'button',
          {
            type: 'submit',
            class: `aeon-btn${assess.status === 'available' ? ' aeon-btn-primary' : ''}`,
            'data-testid': 'campaign-research-btn',
          },
          assess.unlocked
            ? `${assess.info.label} Researched ✓`
            : `Research ${assess.info.label} (${assess.info.knowledge}K · ${assess.info.wood}W)`
        );

        form.append(selectRow, effectCard, researchBtn);
        if (err) {
          form.appendChild(api.createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
        }
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          api.dispatch({ kind: 'research', town: townSelect.value, technology: techSelect.value });
        });
        sheetEl.appendChild(form);
        if (focusControl) researchBtn.focus();
        else restoreInner();
        return;
      }

      // Era & Goal tab
      const gate = getEraGateSummary(state, draftTownId);
      const goal = getCampaignGoalSummary(state);
      const blockers =
        advisor && typeof advisor.campaignBlockers === 'function'
          ? advisor.campaignBlockers(state) || []
          : [];
      const form = api.createEl('form', { class: 'aeon-campaign-form', 'data-testid': 'era-form' });
      const actionRow = api.createEl('div', { class: 'aeon-campaign-action-row' });

      const townSelect = api.createEl('select', {
        class: 'aeon-select',
        'data-testid': 'era-town-select',
        'aria-label': 'Acting town for era advancement',
      });
      for (const s of state.settlements) {
        const opt = api.createEl('option', { value: s.id }, `${s.name} · K${s.stock.knowledge} T${s.stock.tools}`);
        if (s.id === draftTownId) opt.selected = true;
        townSelect.appendChild(opt);
      }
      townSelect.addEventListener('change', () => {
        draftTownId = townSelect.value;
        api.clearInlineError();
        extension.renderOverlay(sheetEl, api, false);
      });

      const advanceEraBtn = api.createEl(
        'button',
        {
          type: 'submit',
          class: `aeon-btn${gate.nextEra ? ' aeon-btn-primary' : ''}`,
          'data-testid': 'campaign-advance-era-btn',
        },
        gate.buttonLabel
      );
      actionRow.append(townSelect, advanceEraBtn);

      const gateSummaryText =
        blockers.length > 0
          ? `Est. next gate: ${blockers[0].text}${blockers.length > 1 ? ` (+${blockers.length - 1} more in Ledger)` : ''}`
          : gate.summary;
      const gateCard = api.createEl(
        'p',
        {
          class: 'aeon-era-gate-card',
          'data-testid': 'campaign-era-gates',
          'data-has-blocker': blockers.length > 0 ? 'true' : undefined,
        },
        gateSummaryText
      );

      const goalStrip = api.createEl('div', {
        class: 'aeon-goal-strip',
        'data-testid': 'campaign-goal-strip',
        'aria-label': 'Commonwealth goal checklist',
      });
      for (const item of goal.items) {
        goalStrip.appendChild(
          api.createEl(
            'span',
            { class: 'aeon-goal-pill', 'data-met': item.met ? 'true' : 'false' },
            `${item.met ? '✓ ' : ''}${item.label}`
          )
        );
      }

      form.append(actionRow, gateCard, goalStrip);
      if (err) {
        form.appendChild(api.createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
      }
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        api.dispatch({ kind: 'advance-era', town: townSelect.value });
      });
      sheetEl.appendChild(form);
      if (focusControl) advanceEraBtn.focus();
      else restoreInner();
    },
    renderLedgerSection(state, api) {
      const c = state.campaign;
      const goal = getCampaignGoalSummary(state);
      const scen = SCENARIO_LABEL[c.scenario] || capitalize(c.scenario);
      const sec = api.createEl('section', { class: 'aeon-panel-section', 'data-testid': 'ledger-campaign-section' });
      sec.appendChild(api.createEl('h3', { class: 'aeon-panel-heading' }, 'Campaign & Research'));

      const grid = api.createEl('div', { class: 'aeon-stats-grid' });
      const cards = [
        ['Scenario & Era', `${scen} · ${capitalize(c.era)}`],
        ['Campaign Goal', goal.achieved ? 'Commonwealth Achieved' : 'Prosper (Industrial)'],
        ['Technologies', `${c.technologies.length}/5 unlocked`],
        ['Domestic Ore', `${goal.maxOre} / 4 delivered`],
      ];
      for (const [k, v] of cards) {
        const card = api.createEl('div', { class: 'aeon-stat-card' });
        card.append(api.createEl('span', {}, k), api.createEl('strong', {}, v));
        grid.appendChild(card);
      }
      sec.appendChild(grid);

      const techSummary =
        c.technologies.length > 0
          ? c.technologies.map((t) => CAMPAIGN_RESEARCH[t]?.label || t).join(', ')
          : 'None yet (Granaries, Surveying available in Foundation).';
      sec.appendChild(api.createEl('p', { class: 'aeon-water-note' }, `Unlocked: ${techSummary}`));

      if (advisor && typeof advisor.campaignBlockers === 'function') {
        const blockers = advisor.campaignBlockers(state) || [];
        if (blockers.length > 0) {
          sec.appendChild(
            api.createEl(
              'p',
              { class: 'aeon-forecast-banner', 'data-testid': 'ledger-campaign-blockers', 'data-status': 'tight' },
              `Est. remaining gates: ${blockers.slice(0, 3).map((b) => b.text).join(' · ')}`
            )
          );
        }
      }

      const openBtn = api.createEl(
        'button',
        { type: 'button', class: 'aeon-btn', 'data-testid': 'ledger-open-campaign-btn' },
        'Open Research & Era Panel'
      );
      openBtn.addEventListener('click', () => {
        draftTownId = pickDefaultTown(state, api.getSelectedTileId());
        draftTech = pickDefaultTech(state);
        api.setOverlay('extension', true);
      });
      sec.appendChild(openBtn);
      return sec;
    },
    getExtraUiState() {
      return {
        campaignTab,
      };
    },
    extendHandle(baseHandle, api) {
      return {
        ...baseHandle,
        openCampaign(opts = {}) {
          if (opts.tab === 'research' || opts.tab === 'era') campaignTab = opts.tab;
          draftTownId = pickDefaultTown(api.getState(), api.getSelectedTileId());
          draftTech = pickDefaultTech(api.getState());
          api.setOverlay('extension', Boolean(opts.focusControl));
        },
        getNextStep() {
          return getNextCampaignStep(api.getState(), advisor);
        },
        focusNextStep() {
          return navigateToNextStep(api);
        },
      };
    },
  };

  return mountPoliticsShell(root, port, { ...options, extension });
}
