// AEON D5 Campaign Guide, Fast Map Return & Challenge/Sandbox Presentation
// Opt-in enhancement layered over mountEraShell using the exact same EraPort (V8 / aeon-eras-d4.1).
// Zero simulation, zero separate runtime, zero persistence, zero fake success states.

import {
  ERA_LABELS,
  ERA_RULESET,
  ERA_TECHS,
  ERA_VERSION,
  evaluateObjectiveBlockers,
  evaluateTechEvidence,
  mountEraShell,
} from './era-shell.mjs';
import { POLITY_RULESET, POLITY_VERSION } from './polity-shell.mjs';

export const CAMPAIGN_PRESETS=Object.freeze([
   Object.freeze({id:'river-trade',mode:'challenge',name:'River Trade',shortName:'River Trade',seed:2055,focus:'Use paid trade to feed a domestic freight network.'}),
   Object.freeze({id:'housing-network',mode:'challenge',name:'Growing Towns',shortName:'Growing Towns',seed:50637,focus:'Build housing and turn real household demand into a productive supply chain.'}),
   Object.freeze({id:'dry-basin',mode:'challenge',name:'Dry Basin',shortName:'Dry Basin',seed:76129,focus:'Balance a diverse basin with an ore-rich frontier and seasonal food pressure.'}),
   Object.freeze({id:'sandbox',mode:'sandbox',name:'Open Sandbox',shortName:'Sandbox',seed:20261128,focus:'Start freely or enter any valid world seed.'}),
  ]);

function getPlayerRealm(eraState) {
  return eraState.world.realms.find((r) => r.id === 1) || eraState.world.realms[0];
}

function validateEraState(eraState, label = 'mountCampaignGuide') {
  if (
    !eraState ||
    eraState.version !== ERA_VERSION ||
    eraState.ruleset !== ERA_RULESET ||
    !eraState.world ||
    eraState.world.version !== POLITY_VERSION ||
    eraState.world.ruleset !== POLITY_RULESET ||
    !eraState.progress ||
    typeof eraState.progress.knowledge !== 'number' ||
    !Array.isArray(eraState.progress.technologies) ||
    !Array.isArray(eraState.progress.achievements)
  ) {
    throw new Error(
      `${label} requires a valid EraState (version === ${ERA_VERSION}, ruleset === '${ERA_RULESET}', world version ${POLITY_VERSION}).`
    );
  }
}

function validateEraPort(port, label = 'mountCampaignGuide') {
  if (
    !port ||
    typeof port.snapshot !== 'function' ||
    typeof port.submit !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error(`${label} requires a valid EraPort (snapshot, submit, subscribe).`);
  }
  const snap = port.snapshot();
  validateEraState(snap, label);
  return snap;
}

/**
 * Pure read-only locator for a sensible open frontier land tile near the player's first town.
 * Respects water, existing towns of any realm, and foreign legal claims. Never mutates state.
 */
export function findRecommendedSettleTile(eraState) {
  const world = eraState.world;
  const player = getPlayerRealm(eraState);
  const base = player.state.base;
  const tiles = base.world.tiles;
  if (!Array.isArray(tiles) || tiles.length === 0) return null;

  const occupiedTiles = new Set();
  for (const r of world.realms) {
    for (const t of r.state.base.towns) occupiedTiles.add(t.tile);
  }
  const foreignClaims = new Set(
    (world.claims || []).filter((c) => c.realm !== 1).map((c) => c.tile)
  );
  const anchor = base.towns[0] ? tiles[base.towns[0].tile] : null;

  let best = null;
  let bestScore = -Infinity;

  for (const t of tiles) {
    if (t.terrain === 'water' || occupiedTiles.has(t.id) || foreignClaims.has(t.id)) continue;
    const dist = anchor ? Math.abs(t.x - anchor.x) + Math.abs(t.y - anchor.y) : 4;
    if (anchor && dist > 12) continue;
    if (base.towns.some(own => {
      const pos=tiles[own.tile];
      return pos&&Math.max(Math.abs(pos.x-t.x),Math.abs(pos.y-t.y))<3;
    })) continue;
    // Fertility is the live V5 terrain field; do not invent worked food output for an uncommitted town.
    const fertility = Number.isFinite(t.fertility) ? t.fertility : 0;
    const bonus = t.terrain === 'plain' || t.terrain === 'plains' ? 35 : t.terrain === 'hill' ? 8 : 0;
    const score = fertility * 2 + bonus + (t.waterAccess ? 8 : 0) - (t.climate === 'cold' ? 20 : 0) - Math.abs(dist - 5);
    if (score > bestScore || (score === bestScore && best && t.id < best.tileId)) {
      bestScore = score;
      best = { tileId: t.id, x: t.x, y: t.y, terrain: t.terrain, food: fertility };
    }
  }
  return best;
}

/**
 * Pure read-only guided next step derived strictly from observed EraState (or optional pure rule advisor).
 * Makes opening steps legible: locate -> settle -> identify food -> route -> research -> Commonwealth.
 * Never fabricates success or uncontracted costs.
 */
export function deriveCampaignStep(eraState, options = {}) {
  if (typeof options.advise === 'function') {
    const ext = options.advise(eraState);
    if (ext && typeof ext.label === 'string' && typeof ext.detail === 'string') {
      return {
        step: ext.step || 'advised',
        tone: ext.tone || 'info',
        label: ext.label,
        detail: ext.detail,
        actionLabel: ext.actionLabel || 'Go → Map',
        action: ext.action || { kind: 'map' },
      };
    }
  }

  const p = eraState.progress;
  const world = eraState.world;
  const player = getPlayerRealm(eraState);
  const base = player.state.base;
  const civic = player.state.civic;

  const inhabited = (t) => (t.adults || 0) + (t.youth || 0) + (t.elders || 0) > 0;
  // Commonwealth remains achieved, but it need not hide a funded next action.
  if (p.objective === 'achieved') {
    const quote=options.recommendFoodRoad;
    if(typeof quote==='function'){
      for(const town of base.towns){
        if(!inhabited(town)||town.focus!=='food'||!town.warnings?.includes('hunger')||
           base.routes.some(r=>r.good==='food'&&r.to===town.id&&base.towns.some(t=>t.id===r.from&&inhabited(t))))continue;
        const road=quote(base,town.id);
        if(road)return {
          step:'commonwealth-reserve-road',tone:'warn',
          label:(p.era==='information'?'Information':'Commonwealth achieved')+' · Food reserve',
          detail:`${town.name} has low stored food, not necessarily missed meals. ${road.fromName} → ${road.toName} costs ${road.cost} timber${road.toTimber?' jointly':''}. Delivery depends on surplus.`,
          actionLabel:`Routes (${road.fromName}) → Map`,action:{kind:'town',tileId:road.tile,tab:'routes'},
        };
      }
    }
    return {
      step: 'achieved',
      tone: 'ok',
      label: p.era==='information'?'✓ Information era reached':'✓ Commonwealth achieved',
      detail: p.era==='information'?'Review the current score, paid civic choices and eligible endings below.':'Commonwealth objective achieved in observed state. Continue playing or start another run.',
      actionLabel: p.era==='information'?'Return to Guide':'Modes & New Run',
      action: { kind: 'guide' },
    };
  }

  // 2. Urgent food shortage / danger warning. An empty town cannot eat or work.
  const starvingTown = base.towns.find(
    (t) => inhabited(t) && (
      (t.stocks && t.stocks.food <= 0) ||
      (Array.isArray(t.warnings) && t.warnings.some((w) => /hunger|food|starv|famine/i.test(String(w)))))
  );
  if (starvingTown) {
    const activeInbound = base.routes.some(r=>r.good==='food'&&r.to===starvingTown.id&&
      base.towns.some(t=>t.id===r.from&&inhabited(t)));
    const road = !activeInbound&&starvingTown.focus==='food'?options.recommendFoodRoad?.(base,starvingTown.id):null;
    if(road)return {
      step:'food-crisis',tone:'danger',
      label:`Food crisis: ${starvingTown.name}`,
      detail:`${starvingTown.name} already farms and has no incoming food road. ${road.fromName} → ${road.toName} costs ${road.cost} timber${road.toTimber?' jointly':''}. Delivery depends on surplus.`,
      actionLabel:`Routes (${road.fromName}) → Map`,
      action:{kind:'town',tileId:road.tile,tab:'routes'},
    };
    const supply = activeInbound ? 'An incoming food road exists; it does not guarantee delivery.' : 'No incoming food road from an inhabited town.';
    return {
      step: 'food-crisis',
      tone: 'danger',
      label: `Food crisis: ${starvingTown.name}`,
      detail: `${starvingTown.name} food reserve is ${starvingTown.stocks.food} before next season’s production. This does not count missed meals. ${supply} Inspect Work to check local food production.`,
      actionLabel: `Inspect ${starvingTown.name} → Map`,
      action: { kind: 'town', tileId: starvingTown.tile, tab: 'work' },
    };
  }

  // 3. Locate & Settle second town (or first town if none)
  if (base.towns.length < 2) {
    const spot = findRecommendedSettleTile(eraState);
    if (spot) {
      return {
        step: 'settle',
        tone: 'info',
        label: `Settle #${base.towns.length + 1}: (${spot.x},${spot.y})`,
        detail: `Locate open ${spot.terrain} at (${spot.x},${spot.y}) on map and found town #${base.towns.length + 1} for routes & Commonwealth.`,
        actionLabel: `Locate (${spot.x},${spot.y}) → Map`,
        action: { kind: 'tile', tileId: spot.tileId, tab: null },
      };
    }
  }

  // 4. Identify low food reserve before famine
  const lowFoodTown = base.towns.find((t) => inhabited(t) && t.stocks && t.stocks.food < 10 && t.focus !== 'food');
  if (lowFoodTown) {
    return {
      step: 'food-focus',
      tone: 'warn',
      label: `Identify food: ${lowFoodTown.name}`,
      detail: `${lowFoodTown.name} holds ${lowFoodTown.stocks.food} food on ${lowFoodTown.focus} focus. Check Work on map.`,
      actionLabel: `Inspect ${lowFoodTown.name} → Map`,
      action: { kind: 'town', tileId: lowFoodTown.tile, tab: 'work' },
    };
  }

  // Only surface resettlement when the same native quote as the town panel verifies a sponsor.
  if (typeof options.describeResettlement === 'function') {
    for (const town of base.towns) {
      if (inhabited(town)) continue;
      const quote = options.describeResettlement(town.id);
      if (!quote?.sponsor) continue;
      return {
        step: 'resettle',
        tone: 'info',
        label: `Resettle ${town.name}`,
        detail: quote.detail,
        actionLabel: `Inspect ${town.name} → Map`,
        action: { kind: 'town', tileId: town.tile, tab: 'work' },
      };
    }
  }

  // 5. Open a supply route between towns
  if (base.towns.filter(inhabited).length >= 2 && base.routes.length === 0) {
    const foodRoad = options.recommendFoodRoad?.(base);
    if(foodRoad)return {
      step:'route',tone:'info',
      label:`Food road: ${foodRoad.fromName} → ${foodRoad.toName}`,
      detail:foodRoad.toTimber
        ? `Joint funding: ${foodRoad.fromName} can pay ${foodRoad.fromTimber} timber and ${foodRoad.toName} ${foodRoad.toTimber}. Delivery depends on surplus.`
        : `${foodRoad.fromName} can pay ${foodRoad.cost} timber. Delivery depends on surplus.`,
      actionLabel:`Routes (${foodRoad.fromName}) → Map`,
      action:{kind:'town',tileId:foodRoad.tile,tab:'routes'},
    };
    const t0 = base.towns.find(inhabited);
    return {
      step: 'route',
      tone: 'info',
      label: `Open route: ${t0.name}`,
      detail: `Link ${t0.name} to another town so seasonal haul supplies reserves and milestones.`,
      actionLabel: `Routes (${t0.name}) → Map`,
      action: { kind: 'town', tileId: t0.tile, tab: 'routes' },
    };
  }

  // 6. Confirm active haul on an existing route
  const hasHaul =
    base.routes.some((r) => r.lastShipped > 0) ||
    (civic.report.deliveries || []).some((d) => d.units > 0) ||
    p.achievements.includes('active-haul');
  if (base.routes.length > 0 && !hasHaul) {
    const route = base.routes[0];
    const report = civic.report.deliveries?.find(d => d.route === route.id && d.units === 0);
    const reason = {
      'destination-reserve': 'the destination had already met its reserve target',
      'source-reserve': 'the source had no stock to spare after its own reserve',
      'destination-full': 'the destination had no storage room',
      'capacity-budget': 'the shared transport capacity was already used',
    }[report?.signal];
    return {
      step: 'haul',
      tone: 'info',
      label: 'Run route haul',
      detail: reason
        ? 'This route shipped nothing last season because '+reason+'. Commonwealth needs an actual delivery.'
        : 'Commonwealth needs an actual delivery. Inspect this route; opening it alone does not count.',
      actionLabel: 'Inspect Route → Map',
      action: { kind: 'route', routeId: route.id },
    };
  }

  // 7. Research opening or next forecast-eligible technology (honest forecast, never fabricated cost)
  if (p.knowledge > 0) {
    const candidate = ERA_TECHS.filter(t=>t!=='public-health').map((t) => evaluateTechEvidence(eraState, t, options.quoteResearch)).find(
      (ev) => ev.status === 'forecast-eligible' || ev.status === 'ready'
    );
    if (candidate) {
      return {
        step: 'research',
        tone: 'info',
        label: candidate.status==='ready'?`Tech: ${candidate.name} ready`:`Tech: ${candidate.name} (Est. K${p.knowledge})`,
        detail: candidate.status==='ready'?candidate.blockers.find(b=>b.kind==='knowledge').label:`${candidate.name} prerequisites met (${candidate.shortEffect}). Rules verify exact spend on submit.`,
        actionLabel: 'Open Tech Tab',
        action: { kind: 'policy', tab: 'tech' },
      };
    }
  }

  // 8. Relationship / pact guidance if needed
  const rels = (world.relations || []).filter((r) => r.a === 1 || r.b === 1);
  const hasActivePact = rels.some((r) => r.stance === 'truce' || r.stance === 'accord');
  const hasRivalry = rels.some((r) => r.stance === 'rivalry');
  if (!hasActivePact && hasRivalry) {
    return {
      step: 'diplomacy',
      tone: 'warn',
      label: 'Secure pact in Realms',
      detail: 'An active pact or non-rivalry supports Commonwealth. Check rival stance in Realms.',
      actionLabel: 'Open Realms Tab',
      action: { kind: 'policy', tab: 'realms' },
    };
  }

  // 9. Steady map play
  return {
    step: 'advance',
    tone: 'ok',
    label: 'Advance season on map',
    detail: 'Towns and supply are active. Return to map and advance seasons to grow knowledge & milestones.',
    actionLabel: 'Return to Map',
    action: { kind: 'map' },
  };
}

/**
 * Pure read-only collector for on-request Details & Warnings inside Campaign Guide.
 * Surfaces real reserves, actual haul, funded programs, warnings, and objective checks.
 */
export function collectOnRequestDetails(eraState) {
  const player = getPlayerRealm(eraState);
  const base = player.state.base;
  const civic = player.state.civic;
  const totalFood = base.towns.reduce((s, t) => s + ((t.stocks && t.stocks.food) || 0), 0);
  const totalShipped = (civic.report.deliveries || []).reduce((s, d) => s + (d.units || 0), 0);
  const totalCap = (civic.report.deliveries || []).reduce((s, d) => s + (d.capacity || 0), 0);
  const funded = civic.report.funded || [];
  const deferred = civic.report.deferred || [];
  const warnings = [];
  for (const t of base.towns) {
    if (Array.isArray(t.warnings)) {
      for (const w of t.warnings) warnings.push(`${t.name}: ${w}`);
    }
  }
  const obj = evaluateObjectiveBlockers(eraState);
  return {
    totalFood,
    townCount: base.towns.length,
    routeCount: base.routes.length,
    totalShipped,
    totalCap,
    funded,
    deferred,
    warnings,
    objective: obj,
  };
}

/**
 * Mount AEON D5 Campaign Guide over mountEraShell using the exact same EraPort (V8).
 * Returns a callable teardown function `() => void`.
 */
export function mountCampaignGuide(root, port, options = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountCampaignGuide requires a valid DOM root element.');
  }

  const presets = Array.isArray(options.presets) && options.presets.length > 0 ? options.presets : CAMPAIGN_PRESETS;
  let activePresetId =
    options.presetId && presets.some((p) => p.id === options.presetId)
      ? options.presetId
      : presets[0].id;
  let pendingPresetId = activePresetId;
  let activeSeed =
    typeof options.seed === 'number' && Number.isInteger(options.seed)
      ? options.seed
      : (presets.find((p) => p.id === activePresetId) || presets[0]).seed;
  let sandboxSeedText = String(
    (presets.find((p) => p.mode === 'sandbox') || presets[0]).seed
  );
  let detailsOpen = false;
  let guideBtn = null;
  let currentPort = port;
  let eraState = validateEraPort(currentPort, 'mountCampaignGuide');
  let innerTeardown = null;
  let destroyed = false;

  const getPreset = (id) => presets.find((p) => p.id === id) || presets[0];

  function focusSheetAlert() {
    const errNode = root.querySelector('[data-testid="sheet-error"]');
    if (errNode && typeof errNode.focus === 'function') {
      errNode.focus();
    }
  }

  function applyStepAction(step, api, switchTab) {
    const act = step.action;
    if (!act || act.kind === 'map') {
      api.closeOverlay();
      return;
    }
    if (act.kind === 'policy') {
      if (typeof switchTab === 'function') switchTab(act.tab || 'tech');
      else api.setOverlay('extension', true);
      return;
    }
    if (act.kind === 'guide') {
      if (typeof switchTab === 'function') switchTab('guide');
      else api.setOverlay('extension', true);
      return;
    }
    if (act.kind === 'town') {
      api.selectTile(act.tileId, { openSheet: true, focusControl: true, pan: true, tab: act.tab || 'work' });
      return;
    }
    if (act.kind === 'tile') {
      api.selectTile(act.tileId, { openSheet: true, focusControl: true, pan: true, tab: act.tab || null });
      return;
    }
    if (act.kind === 'route') {
      api.selectRoute(act.routeId, { openSheet: true, focusControl: true, pan: true });
    }
  }

  function buildGuideExtension() {
    return {
      shellClass: 'aeon-g-shell',
      dockAriaLabel: 'Open regional policy, realms diplomacy, and technology eras',
      dockTitle: 'Policy, Realms & Tech (P / D / T · G Guide · M Map)',
      previewNoteText(label) {
        return `${label}: local deterministic mock EraPort (V8 / ${ERA_RULESET}) for D5 interface development only (not real eraEngine or eraRules).`;
      },
      mountFloatingExtras(floatingTop, api, openPolicyTab) {
        guideBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-g-open-btn',
            'data-testid': 'open-guide-btn',
            'data-mode': getPreset(activePresetId).mode,
            'aria-label': 'Open campaign guide, challenge, and sandbox presets',
            title: 'Campaign Guide & Modes (G)',
          },
          'Guide'
        );
        guideBtn.addEventListener('click', () => {
          pendingPresetId = activePresetId;
          api.clearInlineError();
          openPolicyTab('guide');
        });
        const chip = floatingTop.querySelector('[data-testid="regional-summary-btn"]');
        if (chip && chip.nextSibling) floatingTop.insertBefore(guideBtn, chip.nextSibling);
        else floatingTop.appendChild(guideBtn);
      },
      syncHud(nextEraState, api) {
        eraState = nextEraState;
        if (guideBtn) {
          const preset = getPreset(activePresetId);
          guideBtn.setAttribute('data-mode', preset.mode);
          guideBtn.hidden = api.getActiveOverlay() !== 'none';
          const ready=options.goalReady?.(nextEraState)===true;
          const label=ready?'Goal ready':'Guide';
          if(guideBtn.textContent!==label)guideBtn.textContent=label;
          guideBtn.setAttribute('aria-label',ready?'Open Guide to finish your campaign goal':'Open campaign guide, challenge, and sandbox presets');
        }
      },
      buildSummary(nextEraState) {
        eraState = nextEraState;
        const step = deriveCampaignStep(eraState, options);
        return {
          tone: step.tone,
          label: step.label,
          detail: step.detail,
          action: step.action.kind === 'map' ? { kind: 'guide' } : step.action,
        };
      },
      renderGuideSheet(sheetEl, api, focusControl, restoreInner, switchTab) {
        const activePreset = getPreset(activePresetId);
        const pendingPreset = getPreset(pendingPresetId);
        const p = eraState.progress;
        const eraName = ERA_LABELS[p.era] || p.era;
        const step = deriveCampaignStep(eraState, options);
        const err = api.getInlineError();

        sheetEl.setAttribute('aria-label', 'Campaign guide, next action, and challenge or sandbox modes');

        // 1. Header
        const header = api.createEl('div', { class: 'aeon-d-sheet-header' });
        const titles = api.createEl('div', { class: 'aeon-d-sheet-titles' });
        titles.append(
          api.createEl(
            'h2',
            { class: 'aeon-d-sheet-title', 'data-testid': 'guide-sheet-title' },
            `Guide · ${activePreset.shortName}`
          ),
          api.createEl(
            'p',
            { class: 'aeon-d-sheet-sub', 'data-testid': 'guide-sheet-sub' },
            `T${eraState.world.turn} · ${eraName} · K${p.knowledge} · Seed ${activeSeed} · ${activePreset.mode === 'sandbox' ? 'Sandbox' : 'Challenge'}`
          )
        );
        const closeBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-d-btn-icon',
            'data-testid': 'close-sheet-btn',
            'aria-label': 'Close campaign guide and return to map',
          },
          '×'
        );
        closeBtn.addEventListener('click', () => api.closeOverlay());
        header.append(titles, closeBtn);
        sheetEl.appendChild(header);

        // 2. Guided Next Step + Direct Return to Map
        const stepCard = api.createEl('div', {
          class: 'aeon-g-step-card',
          'data-tone': step.tone,
          'data-testid': 'guide-next-step-card',
        });
        const stepP = api.createEl('p', { class: 'aeon-g-step-text', 'data-testid': 'guide-next-step-text' });
        stepP.append(api.createEl('strong', {}, `Next: ${step.label} — `), document.createTextNode(step.detail));
        stepCard.appendChild(stepP);

        const stepActions = api.createEl('div', { class: 'aeon-g-step-actions' });
        const nextBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-d-btn-primary',
            'data-testid': 'guide-next-action-btn',
          },
          step.actionLabel
        );
        nextBtn.addEventListener('click', () => applyStepAction(step, api, switchTab));

        const mapBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-g-map-btn',
            'data-testid': 'guide-return-map-btn',
            'aria-label': 'Return directly to map',
            title: 'Return to Map (M / Esc)',
          },
          '← Map'
        );
        mapBtn.addEventListener('click', () => api.closeOverlay());
        stepActions.append(nextBtn, mapBtn);
        stepCard.appendChild(stepActions);
        sheetEl.appendChild(stepCard);

        if (typeof options.renderTradeChallenge === 'function') {
          const challenge = api.createEl('div', {'data-testid': 'optional-trade-challenge'});
          sheetEl.appendChild(challenge);
          options.renderTradeChallenge(challenge);
          if(options.isTradeChallenge){
            if(focusControl)nextBtn.focus();
            else if(typeof restoreInner==='function')restoreInner();
            return;
          }
        }

        // 3. Challenge & Sandbox preset row (exact same V8 EraPort engine)
        const modeGrid = api.createEl('div', {
          class: 'aeon-g-mode-grid',
          role: 'group',
          'aria-label': 'Select short challenge or sandbox mode (same engine)',
        });
        for (const preset of presets) {
          const selected = preset.id === pendingPresetId;
          const btn = api.createEl(
            'button',
            {
              type: 'button',
              class: 'aeon-d-btn',
              'data-testid': `guide-preset-${preset.id}`,
              'aria-pressed': selected ? 'true' : 'false',
              title: `${preset.name}: ${preset.focus}`,
            },
            preset.shortName
          );
          btn.addEventListener('click', () => {
            pendingPresetId = preset.id;
            api.clearInlineError();
            api.setOverlay('extension', false);
          });
          modeGrid.appendChild(btn);
        }
        sheetEl.appendChild(modeGrid);

        // 4. Start / Sandbox Seed + On-Request Details toggle
        const startRow = api.createEl('div', { class: 'aeon-g-start-row' });
        let seedInput = null;
        if (pendingPreset.mode === 'sandbox') {
          seedInput = api.createEl('input', {
            type: 'number',
            class: 'aeon-g-seed-input',
            'data-testid': 'guide-seed-input',
            'aria-label': 'Sandbox integer seed (0 to 4294967295)',
            value: sandboxSeedText,
            min: '0',
            max: '4294967295',
            step: '1',
          });
          seedInput.addEventListener('input', () => {
            sandboxSeedText = seedInput.value;
          });
          startRow.appendChild(seedInput);
        } else {
          startRow.appendChild(
            api.createEl(
              'p',
              { class: 'aeon-g-preset-note', 'data-testid': 'guide-preset-note', title: pendingPreset.focus },
              pendingPreset.focus
            )
          );
        }

        const startBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-g-start-btn',
            'data-testid': 'guide-start-preset-btn',
          },
          pendingPreset.mode === 'sandbox' ? 'Start' : 'Start Run'
        );
        startBtn.addEventListener('click', () => {
          const chosenSeed =
            pendingPreset.mode === 'sandbox' ? Number(sandboxSeedText.trim()) : pendingPreset.seed;
          if (!Number.isInteger(chosenSeed) || chosenSeed < 0 || chosenSeed > 0xffffffff) {
            const msg = 'Enter an integer seed from 0 to 4294967295.';
            api.setInlineError(msg);
            api.announce(msg, true);
            api.syncAll();
            focusSheetAlert();
            return;
          }
          if (typeof options.onSelectPreset !== 'function') {
            const msg = 'Host controls new runs — use Save/Restart menu to switch seeds.';
            api.setInlineError(msg);
            api.announce(msg, true);
            api.syncAll();
            focusSheetAlert();
            return;
          }
          let result;
          try {
            result = options.onSelectPreset({
              presetId: pendingPreset.id,
              mode: pendingPreset.mode,
              seed: chosenSeed,
            });
          } catch (e) {
            const msg = e instanceof Error ? e.message : 'Could not start selected run.';
            api.setInlineError(msg);
            api.announce(msg, true);
            api.syncAll();
            focusSheetAlert();
            return;
          }
          if (result && typeof result.snapshot === 'function' && typeof result.submit === 'function') {
            try {
              validateEraPort(result, 'onSelectPreset');
            } catch (e) {
              const msg = e instanceof Error ? e.message : 'Returned port is not a valid V8 EraPort.';
              api.setInlineError(msg);
              api.announce(msg, true);
              api.syncAll();
              focusSheetAlert();
              return;
            }
            activePresetId = pendingPreset.id;
            activeSeed = chosenSeed;
            detailsOpen = false;
            mountInner(result);
            if (guideBtn && typeof guideBtn.focus === 'function') guideBtn.focus();
            return;
          }
          if (result && result.ok === false) {
            const msg = result.reason || 'Run change refused by host.';
            api.setInlineError(msg);
            api.announce(msg, true);
            api.syncAll();
            focusSheetAlert();
            return;
          }
          activePresetId = pendingPreset.id;
          activeSeed = chosenSeed;
          api.clearInlineError();
          api.closeOverlay();
          api.showToast(`Started ${pendingPreset.name} (Seed ${chosenSeed}).`, 'ok');
        });

        const detailsBtn = api.createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-d-btn aeon-g-details-btn',
            'data-testid': 'guide-details-toggle',
            'aria-expanded': detailsOpen ? 'true' : 'false',
          },
          detailsOpen ? 'Hide ▲' : 'Details ▾'
        );
        detailsBtn.addEventListener('click', () => {
          detailsOpen = !detailsOpen;
          api.setOverlay('extension', false);
        });

        startRow.append(startBtn, detailsBtn);
        sheetEl.appendChild(startRow);

        // 5. On-Request Observed Details & Warnings (strictly collapsed by default)
        if (detailsOpen) {
          const det = collectOnRequestDetails(eraState);
          const panel = api.createEl('div', {
            class: 'aeon-g-details-panel',
            'data-testid': 'guide-details-panel',
            'aria-label': 'Observed reserves, route haul, funded services, and objective checks',
          });
          panel.append(
            api.createEl('span', { class: 'aeon-e-blocker', 'data-met': det.totalFood > 0 ? 'true' : 'false' }, `Food ${det.totalFood}`),
            api.createEl('span', { class: 'aeon-e-blocker', 'data-met': det.totalShipped > 0 ? 'true' : 'false' }, `Haul ${det.totalShipped}/${det.totalCap}`),
            api.createEl(
              'span',
              { class: 'aeon-e-blocker', 'data-met': det.funded.length > 0 ? 'true' : 'forecast' },
              det.funded.length > 0 ? `Funded: ${det.funded.join(', ')}` : 'Funded: none'
            )
          );
          if (det.warnings.length > 0) {
            panel.appendChild(
              api.createEl('span', { class: 'aeon-e-blocker', 'data-met': 'false', 'data-testid': 'guide-warning-pill' }, `✕ ${det.warnings[0]}`)
            );
          }
          for (const item of det.objective.items) {
            panel.appendChild(
              api.createEl('span', { class: 'aeon-e-blocker', 'data-met': String(item.met) }, `${item.symbol} ${item.label}`)
            );
          }
          sheetEl.appendChild(panel);
        }

        // 6. Inline authoritative error/refusal alert (accessible focus target)
        if (err) {
          sheetEl.appendChild(
            api.createEl(
              'p',
              {
                class: 'aeon-d-error aeon-e-error-focus',
                role: 'alert',
                tabindex: '-1',
                'data-testid': 'sheet-error',
              },
              err
            )
          );
        }

        if (focusControl) nextBtn.focus();
        else if (typeof restoreInner === 'function') restoreInner();
      },
      renderLedgerSection(nextEraState, api, openPolicyTab) {
        eraState = nextEraState;
        const preset = getPreset(activePresetId);
        const step = deriveCampaignStep(eraState, options);
        const sec = api.createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-guide-section' });
        sec.appendChild(
          api.createEl(
            'h3',
            { class: 'aeon-d-section-title' },
            `Campaign Guide · ${preset.name} (Seed ${activeSeed})`
          )
        );
        sec.appendChild(
          api.createEl('p', { class: 'aeon-d-note', 'data-testid': 'ledger-guide-step' }, `Next step: ${step.label} — ${step.detail}`)
        );
        const row = api.createEl('div', { class: 'aeon-g-step-actions' });
        const openBtn = api.createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn', 'data-testid': 'ledger-open-guide-btn' },
          'Open Guide & Modes'
        );
        openBtn.addEventListener('click', () => openPolicyTab('guide'));
        const mapBtn = api.createEl(
          'button',
          { type: 'button', class: 'aeon-d-btn aeon-g-map-btn', 'data-testid': 'ledger-return-map-btn' },
          '← Map'
        );
        mapBtn.addEventListener('click', () => api.closeOverlay());
        row.append(openBtn, mapBtn);
        sec.appendChild(row);
        return sec;
      },
      onKeyDown(e, api, openPolicyTab) {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
        if (e.key === 'g' || e.key === 'G') {
          e.preventDefault();
          const ui = innerTeardown ? innerTeardown.getUiState() : null;
          if (api.getActiveOverlay() === 'extension' && ui && ui.policyTab === 'guide') {
            api.closeOverlay();
          } else {
            pendingPresetId = activePresetId;
            openPolicyTab('guide');
          }
          return true;
        }
        if (e.key === 'm' || e.key === 'M') {
          if (api.getActiveOverlay() !== 'none') {
            e.preventDefault();
            api.closeOverlay();
            api.announce('Returned to map.');
            return true;
          }
        }
        return false;
      },
    };
  }

  function mountInner(nextPort) {
    if (innerTeardown) {
      innerTeardown();
      innerTeardown = null;
    }
    currentPort = nextPort;
    eraState = validateEraPort(currentPort, 'mountCampaignGuide');
    innerTeardown = mountEraShell(root, currentPort, {
      ...options,
      guideExtension: buildGuideExtension(),
    });
  }

  mountInner(currentPort);

  function teardown() {
    if (destroyed) return;
    destroyed = true;
    if (innerTeardown) {
      innerTeardown();
      innerTeardown = null;
    }
    guideBtn = null;
  }
  teardown.destroy = teardown;
  teardown.getEraState = () => (innerTeardown ? innerTeardown.getEraState() : eraState);
  teardown.getState = () => teardown.getEraState();
  teardown.getCamera = () => (innerTeardown ? innerTeardown.getCamera() : null);
  teardown.getUiState = () => (innerTeardown ? innerTeardown.getUiState() : null);
  teardown.getGuideState = () => ({
    presetId: activePresetId,
    mode: getPreset(activePresetId).mode,
    seed: activeSeed,
    detailsOpen,
  });
  teardown.selectTile = (tileId, opts) => {
    if (innerTeardown) innerTeardown.selectTile(tileId, opts);
  };
  teardown.selectRoute = (routeId, opts) => {
    if (innerTeardown) innerTeardown.selectRoute(routeId, opts);
  };

  return teardown;
}
