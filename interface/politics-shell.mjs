// AEON M4 Border Accord Full-Screen Shell (dependency-free, PortV3-injected, reuses M1/M3 base modules)

import {
  clampCamera,
  fitCamera,
  panCameraBy,
  panToTile,
  renderMap,
  screenToTile,
  tileToScreen,
  zoomCameraAt,
} from './map-renderer.mjs';
import {
  RESOURCE_META,
  getRoadGeometry,
  getRoadStatus,
  hitTestRoad,
  renderNetworkLinks,
} from './network-overlay.mjs';
import {
  ACCORD_TARGET_FOOD,
  CHARTER_INFO,
  COMPACT_MIN_TRUST,
  MAX_CLAIMS,
  MAX_TRUST,
  getClaimAssessment,
  getDiplomacySummary,
  manhattan,
  renderPoliticsOverlay,
} from './politics-overlay.mjs';

const SEASONS = [
  { short: 'Spr', long: 'Spring' },
  { short: 'Sum', long: 'Summer' },
  { short: 'Aut', long: 'Autumn' },
  { short: 'Win', long: 'Winter' },
];

const PRIORITIES = [
  { id: 'food', label: 'Food' },
  { id: 'growth', label: 'Growth' },
  { id: 'industry', label: 'Industry' },
  { id: 'knowledge', label: 'Knowledge' },
];

const TRADED_RESOURCES = ['food', 'wood', 'stone', 'ore', 'tools'];
const CHARTERS = ['council', 'stewards'];
const NETWORK_MAX_DISTANCE = 8;
const NETWORK_MAX_ROADS = 32;

const SUGGESTED_NAMES = [
  'Harbor',
  'Hearth',
  'Greenvale',
  'Timberfall',
  'Sunreach',
  'Stoneford',
  'Highwatch',
  'Meadowrun',
  'Clearwater',
  'Oakhaven',
  'Redcliff',
  'Dawnspire',
];

function formatClock(tick) {
  const safeTick = Math.max(0, Math.floor(tick));
  const year = Math.floor(safeTick / 4) + 1;
  const season = SEASONS[safeTick % 4];
  return {
    short: `Y${year} · ${season.short}`,
    long: `Year ${year}, ${season.long} (Tick ${safeTick})`,
  };
}

function capitalize(word) {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : '';
}

function totalResources(state) {
  const totals = { food: 0, wood: 0, stone: 0, ore: 0, tools: 0, knowledge: 0 };
  for (const s of state.settlements) {
    totals.food += s.stock.food;
    totals.wood += s.stock.wood;
    totals.stone += s.stock.stone;
    totals.ore += s.stock.ore;
    totals.tools += s.stock.tools;
    totals.knowledge += s.stock.knowledge;
  }
  return totals;
}

function townName(state, id) {
  const found = state.settlements.find((s) => s.id === id);
  return found ? found.name : id;
}

function trustTier(trust) {
  if (trust <= 0) return 'hostile';
  if (trust >= COMPACT_MIN_TRUST) return 'accord';
  return 'cautious';
}

function suggestSettlementName(tileId, state) {
  const used = new Set(state.settlements.map((s) => s.name.toLowerCase()));
  for (let offset = 0; offset < SUGGESTED_NAMES.length; offset++) {
    const candidate = SUGGESTED_NAMES[(tileId + offset) % SUGGESTED_NAMES.length];
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `Outpost ${state.settlements.length + 1}`;
}

function findBestClaimTown(state, tileId) {
  const tile = state.tiles[tileId];
  if (!tile || state.settlements.length === 0) return null;
  let best = state.settlements[0];
  let bestScore = Infinity;
  for (const s of state.settlements) {
    const dist = manhattan(state.tiles[s.tile], tile);
    // Prefer exact legal claim distance (2 or 3), then closest
    const score = dist === 2 || dist === 3 ? dist : dist + 100;
    if (score < bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

function findBestDiplomacyTown(state) {
  const nTile = state.tiles[state.politics.neighborTile];
  if (!nTile || state.settlements.length === 0) return null;
  let best = state.settlements[0];
  let bestScore = -Infinity;
  for (const s of state.settlements) {
    const dist = manhattan(state.tiles[s.tile], nTile);
    const inRange = dist <= NETWORK_MAX_DISTANCE ? 100 : 0;
    const score = inRange + s.stock.food - dist;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

function createEl(tag, attrs = {}, text = '') {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'hidden') el.hidden = Boolean(v);
    else el.setAttribute(k, String(v));
  }
  if (text) el.textContent = text;
  return el;
}

function describeEventV3(ev, state) {
  if (ev.kind === 'charter-changed') {
    const info = CHARTER_INFO[ev.charter] || CHARTER_INFO.council;
    return `Charter set to ${info.label} (${info.summary}).`;
  }
  if (ev.kind === 'border-claimed') {
    const tile = state.tiles[ev.tile];
    const coords = tile ? `(${tile.x}, ${tile.y})` : `#${ev.tile}`;
    return `${townName(state, ev.town)} claimed outpost at ${coords}.`;
  }
  if (ev.kind === 'relation') {
    const town = townName(state, ev.town);
    const neighbor = state.politics.neighborName;
    if (ev.action === 'aid') return `${town} sent aid to ${neighbor} (Trust ${ev.trust}/${MAX_TRUST}).`;
    if (ev.action === 'compact') return `${town} opened a Compact with ${neighbor} (Trust ${ev.trust}/${MAX_TRUST}).`;
    if (ev.action === 'trade') return `${town} traded food for ore with ${neighbor}.`;
    if (ev.action === 'tension') return `Border tension with ${neighbor} (Trust ${ev.trust}/${MAX_TRUST}).`;
    return `Relation update with ${neighbor} (Trust ${ev.trust}/${MAX_TRUST}).`;
  }
  if (ev.kind === 'accord-achieved') {
    return `The Border Accord achieved via ${townName(state, ev.town)}!`;
  }
  if (ev.kind === 'shipment') {
    const from = townName(state, ev.from);
    const to = townName(state, ev.to);
    const res = capitalize(ev.resource);
    return ev.amount > 0
      ? `${from} → ${to}: shipped ${ev.amount} ${res}.`
      : `${from} → ${to}: 0 ${res} sent (held/blocked).`;
  }
  if (ev.kind === 'migration') {
    return `Migration: ${ev.people} moved ${townName(state, ev.from)} → ${townName(state, ev.to)}.`;
  }
  if (ev.kind === 'network-goal') {
    return `Network goal achieved at ${townName(state, ev.settlement)}!`;
  }
  const name = townName(state, ev.settlement);
  if (ev.kind === 'founded') return `Founded ${name}.`;
  if (ev.kind === 'priority') {
    const town = state.settlements.find((s) => s.id === ev.settlement);
    return `${name} priority set to ${town ? capitalize(town.priority) : 'updated'}.`;
  }
  if (ev.kind === 'stock') {
    const res = capitalize(ev.resource || 'stock');
    const sign = (ev.delta || 0) >= 0 ? '+' : '';
    return `${name}: ${sign}${ev.delta ?? 0} ${res}.`;
  }
  if (ev.kind === 'shortage') return `${capitalize(ev.resource || 'food')} shortage in ${name}!`;
  if (ev.kind === 'objective') return `Objective achieved: Early Town (${name})!`;
  return `${ev.kind}`;
}

/**
 * Mount the AEON M4 Border Accord full-screen map shell onto a DOM container.
 * Consumes injected PortV3 strictly; never mutates state, runs gameplay rules, or touches storage.
 *
 * @param {HTMLElement} root
 * @param {import('../m4-contracts.mts').PortV3} port
 * @param {{ mode?: 'live' | 'mock', mockLabel?: string, showGuide?: boolean }} [options]
 */
export function mountPoliticsShell(root, port, options = {}) {
  if (!root) throw new Error('mountPoliticsShell requires a root element.');
  if (
    !port ||
    typeof port.getState !== 'function' ||
    typeof port.dispatch !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountPoliticsShell requires a valid PortV3 implementation.');
  }

  const ext = options.extension || null;
  const expectedRulesVersion = ext?.rulesVersion ?? 3;

  let state = port.getState();
  if (
    !state ||
    state.rulesVersion !== expectedRulesVersion ||
    !state.network ||
    !state.politics ||
    (ext?.validateState && !ext.validateState(state))
  ) {
    throw new Error(
      ext?.invalidStateMessage ||
        'mountPoliticsShell requires a StateV3 (rulesVersion === 3 with network and politics).'
    );
  }

  const mode = options.mode === 'mock' ? 'mock' : 'live';
  const mockLabel = options.mockLabel || ext?.defaultMockLabel || 'M4 mock fixture preview';

  let viewport = { width: 320, height: 420 };
  let camera = fitCamera(viewport.width, viewport.height, state.config.width, state.config.height);
  let hasFittedInitialViewport = false;
  let selectedTileId = null;
  let selectedRoadId = null;
  let settlementTab = 'priority'; // 'priority' | 'supply'
  let landTab = 'claim'; // 'claim' | 'found'
  let neighborTab = 'diplomacy'; // 'diplomacy' | 'charter'
  let activeOverlay = 'none'; // 'none' | 'context' | 'neighbor' | 'road' | 'extension' | 'secondary'
  let guideDismissed = options.showGuide === false;
  let keyboardActive = false;
  let inlineError = '';
  let draftName = '';
  let draftTileId = null;
  let draftDestId = '';
  let draftResource = 'food';
  let draftOriginId = null;
  let draftClaimTownId = '';
  let draftDiplomacyTownId = '';
  let pendingCommand = null;
  let lastFocusReturnEl = null;
  let renderCount = 0;
  let rafId = 0;
  let feedbackTimer = 0;
  let calloutTimer = 0;
  let destroyed = false;

  /** @type {{ text: string, tone: 'info' | 'success' | 'shortage' | 'error' } | null} */
  let feedback = null;
  /** @type {Array<{ tileId: number, text: string, tone: 'info' | 'success' | 'shortage' }>} */
  let callouts = [];
  /** @type {Set<string>} */
  let shortageSettlementIds = new Set();
  /** @type {Map<string, any>} */
  let lastShipmentByRoad = new Map();
  /** @type {Array<{ tick: number, kind: string, text: string }>} */
  let chronicle = [];

  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  function isReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  root.innerHTML = '';

  const shell = createEl('div', {
    class: `aeon-shell aeon-network-shell aeon-politics-shell${ext?.shellClass ? ` ${ext.shellClass}` : ''}`,
    'data-aeon-mode': mode,
    'data-aeon-rules': String(expectedRulesVersion),
    'data-aeon-overlay': 'none',
  });

  const politeLive = createEl('div', {
    class: 'aeon-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true',
  });
  const assertiveLive = createEl('div', {
    class: 'aeon-sr-only',
    role: 'alert',
    'aria-live': 'assertive',
    'aria-atomic': 'true',
  });

  // 1. Minimal Top HUD (<header>) — Clock + MOCK + Food / Wood / Trust + compact Alert & Ledger
  const hud = createEl('header', {
    class: 'aeon-hud',
    role: 'banner',
    'aria-label': 'Civilization and border accord status',
  });

  const clockGroup = createEl('div', { class: 'aeon-hud-clock-group' });
  const clockEl = createEl('span', { class: 'aeon-clock', 'data-testid': 'hud-clock' });
  clockGroup.appendChild(clockEl);

  const mockBadge = createEl(
    'span',
    {
      class: 'aeon-mock-badge',
      'data-testid': 'mock-badge',
      title: `${mockLabel} — not integrated V3 simulation`,
      'aria-label': `${mockLabel} — not integrated V3 simulation`,
      hidden: mode !== 'mock',
    },
    'MOCK'
  );
  clockGroup.appendChild(mockBadge);

  const resourcesEl = createEl('div', { class: 'aeon-resources', 'aria-label': 'Key accord indicators' });
  const hudPills = {};
  for (const item of [
    { key: 'food', short: 'F', label: 'Food' },
    { key: 'wood', short: 'W', label: 'Wood' },
    { key: 'trust', short: 'T', label: 'Trust' },
  ]) {
    const pill = createEl('div', { class: 'aeon-res-pill', 'data-testid': `res-${item.key}` });
    const dot = createEl('span', { class: 'aeon-res-dot', 'data-res': item.key, 'aria-hidden': 'true' });
    const shortLabel = createEl('span', { class: 'aeon-res-short', 'aria-hidden': 'true' }, item.short);
    const label = createEl('span', { class: 'aeon-res-label', 'aria-hidden': 'true' }, item.label);
    const value = createEl('span', { class: 'aeon-res-val' }, '0');
    pill.append(dot, shortLabel, label, value);
    resourcesEl.appendChild(pill);
    hudPills[item.key] = { pill, value };
  }

  const hudActions = createEl('div', { class: 'aeon-hud-actions' });
  const alertChipBtn = createEl('button', {
    type: 'button',
    class: 'aeon-btn aeon-alert-chip',
    'data-testid': 'hud-alert-chip',
    'data-visible': 'false',
  });
  const ledgerBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon aeon-ledger-btn',
      'data-testid': 'open-ledger-btn',
      'aria-label': 'Open border accord and network ledger',
      'aria-expanded': 'false',
      title: 'Accord Ledger & Chronicle (L)',
    },
    '☰'
  );
  const ledgerDot = createEl('span', {
    class: 'aeon-ledger-dot',
    'aria-hidden': 'true',
    hidden: true,
  });
  ledgerBtn.appendChild(ledgerDot);
  hudActions.append(alertChipBtn, ledgerBtn);
  hud.append(clockGroup, resourcesEl, hudActions);

  // 2. Map Stage (<main>)
  const mapStage = createEl('main', {
    class: 'aeon-map-stage',
    'data-testid': 'map-stage',
    tabindex: '0',
    role: 'application',
    'aria-label':
      'World map with neighbor polity, border claims, and supply lines. Arrow keys move cursor, Enter inspects, B opens neighbor diplomacy, R cycles supply lines.',
  });

  const canvas = createEl('canvas', {
    class: 'aeon-map-canvas',
    'data-testid': 'map-canvas',
    'aria-hidden': 'true',
  });
  mapStage.appendChild(canvas);

  const stageBanners = createEl('div', { class: 'aeon-stage-banners' });

  const guideBanner = createEl('div', {
    class: 'aeon-guide-banner',
    'data-testid': 'guide-banner',
    role: 'region',
    'aria-label': 'Border accord guide',
  });
  const guideText = createEl('div', { class: 'aeon-guide-text' });
  const guideDismissBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'dismiss-guide-btn',
      'aria-label': 'Dismiss guide',
      title: 'Dismiss guide',
    },
    '×'
  );
  guideBanner.append(guideText, guideDismissBtn);

  const mobileAlertBtn = createEl('button', {
    type: 'button',
    class: 'aeon-btn aeon-mobile-alert-btn',
    'data-testid': 'mobile-alert-btn',
    hidden: true,
  });

  const feedbackToast = createEl('div', {
    class: 'aeon-feedback-toast',
    'data-testid': 'feedback-toast',
    hidden: true,
  });

  stageBanners.append(guideBanner, mobileAlertBtn, feedbackToast);
  mapStage.appendChild(stageBanners);

  // Single Contextual Overlay (tile / settlement / neighbor / road; NEVER scrolls)
  const contextSheet = createEl('aside', {
    class: 'aeon-context-sheet',
    'data-testid': 'context-sheet',
    role: 'region',
    'aria-label': 'Selected place or diplomacy actions',
    hidden: true,
  });
  mapStage.appendChild(contextSheet);

  // Single Secondary Panel (Accord & Network Ledger; ONLY internally scrollable surface)
  const secondaryPanel = createEl('aside', {
    class: 'aeon-secondary-panel',
    'data-testid': 'secondary-panel',
    role: 'region',
    'aria-label': 'Border accord ledger and chronicle',
    hidden: true,
  });
  const secondaryHeader = createEl('div', { class: 'aeon-secondary-header' });
  const secondaryTitle = createEl('h2', { class: 'aeon-sheet-title' }, 'Border Accord Ledger');
  const secondaryCloseBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'close-ledger-btn',
      'aria-label': 'Close accord ledger',
      title: 'Close ledger (Escape)',
    },
    '×'
  );
  secondaryHeader.append(secondaryTitle, secondaryCloseBtn);
  const secondaryBody = createEl('div', {
    class: 'aeon-secondary-body',
    'data-testid': 'secondary-scroll-body',
    tabindex: '0',
    'aria-label': 'Border accord details',
  });
  secondaryPanel.append(secondaryHeader, secondaryBody);
  mapStage.appendChild(secondaryPanel);

  // 3. Bottom Control Dock (Zoom/Fit + Single Core Advance Button)
  const dock = createEl('footer', {
    class: 'aeon-dock',
    role: 'contentinfo',
    'aria-label': 'Map camera and season controls',
  });

  const zoomGroup = createEl('div', {
    class: 'aeon-zoom-group',
    role: 'group',
    'aria-label': 'Map zoom and view controls',
  });
  const zoomOutBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'zoom-out-btn',
      'aria-label': 'Zoom out',
      title: 'Zoom out (-)',
    },
    '−'
  );
  const zoomInBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'zoom-in-btn',
      'aria-label': 'Zoom in',
      title: 'Zoom in (+)',
    },
    '+'
  );
  const fitBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'fit-view-btn',
      'aria-label': 'Center and fit map',
      title: 'Reset map view (0)',
    },
    '⌖'
  );
  zoomGroup.append(zoomOutBtn, zoomInBtn, fitBtn);

  const advanceBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-primary aeon-advance-btn',
      'data-testid': 'advance-btn',
      'aria-label': 'Advance season',
      title: 'Advance season (N)',
    },
    'Advance Season'
  );

  const extApi = {
    getState: () => state,
    getSelectedTileId: () => selectedTileId,
    getInlineError: () => inlineError,
    clearInlineError: () => {
      inlineError = '';
    },
    getActiveOverlay: () => activeOverlay,
    setOverlay: (next, focus = false) => setOverlay(next, focus),
    closeOverlay: () => closeOverlayAndRestoreFocus(),
    dispatch: (cmd) => dispatchCommand(cmd),
    focusMap: () => mapStage.focus(),
    focusControlByTestId: (testid) => {
      const target = shell.querySelector(`[data-testid="${testid}"]`);
      if (target && typeof target.focus === 'function') target.focus();
    },
    openTileAction: (tileId, opts = {}) => {
      const tile = state.tiles[tileId];
      if (!tile) return;
      selectedTileId = tile.id;
      selectedRoadId = null;
      inlineError = '';
      camera = panToTile(
        camera,
        tile.x,
        tile.y,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
      if (opts.tab === 'priority' || opts.tab === 'supply') settlementTab = opts.tab;
      if (opts.tab === 'claim' || opts.tab === 'found') landTab = opts.tab;
      if (opts.claimTownId) draftClaimTownId = opts.claimTownId;
      if (opts.roadOriginId) draftOriginId = opts.roadOriginId;
      if (opts.roadDestId) draftDestId = opts.roadDestId;
      if (opts.roadResource) draftResource = opts.roadResource;
      setOverlay('context', !opts.focusTestId);
      if (opts.focusTestId) {
        const target = contextSheet.querySelector(`[data-testid="${opts.focusTestId}"]`);
        if (target && typeof target.focus === 'function') target.focus();
      }
    },
    openNeighborAction: (opts = {}) => {
      if (opts.townId) draftDiplomacyTownId = opts.townId;
      selectNeighbor({
        openSheet: true,
        focusControl: !opts.focusTestId,
        tab: opts.tab === 'charter' ? 'charter' : 'diplomacy',
      });
      if (opts.focusTestId) {
        const target = contextSheet.querySelector(`[data-testid="${opts.focusTestId}"]`);
        if (target && typeof target.focus === 'function') target.focus();
      }
    },
    announce: (msg, assertive = false) => announce(msg, assertive),
    createEl,
    townName: (id) => townName(state, id),
    capitalize,
  };

  const extDockControl = ext?.createDockControl ? ext.createDockControl(extApi) : null;
  if (extDockControl) {
    dock.append(zoomGroup, extDockControl, advanceBtn);
  } else {
    dock.append(zoomGroup, advanceBtn);
  }
  shell.append(politeLive, assertiveLive, hud, mapStage, dock);
  root.appendChild(shell);

  // Demand-driven Canvas Painter (idle painter stops completely)
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

  function syncCanvasSize() {
    const rect = mapStage.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const sizeChanged = nextW !== viewport.width || nextH !== viewport.height;
    viewport = { width: nextW, height: nextH };

    if (!hasFittedInitialViewport && nextW > 1 && nextH > 1) {
      camera = fitCamera(viewport.width, viewport.height, state.config.width, state.config.height);
      hasFittedInitialViewport = true;
    } else if (sizeChanged) {
      camera = clampCamera(camera, viewport.width, viewport.height, state.config.width, state.config.height);
    }

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const pixelW = Math.round(viewport.width * dpr);
    const pixelH = Math.round(viewport.height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function getTensionPreviewTileId() {
    if (activeOverlay !== 'context' || selectedTileId === null || landTab !== 'claim') return null;
    if (selectedTileId === state.politics.neighborTile) return null;
    if (state.settlements.some((s) => s.tile === selectedTileId)) return null;
    if (state.politics.claims.some((c) => c.tile === selectedTileId)) return null;
    const townId = draftClaimTownId || state.settlements[0]?.id || '';
    if (!townId) return null;
    const assess = getClaimAssessment(state, selectedTileId, townId);
    return assess.nearNeighbor && assess.validTerrain && !assess.occupiedOrOwned ? selectedTileId : null;
  }

  function paintNow() {
    rafId = 0;
    if (destroyed || !ctx) return;
    syncCanvasSize();
    renderMap(ctx, viewport, camera, state, {
      selectedTileId: activeOverlay === 'road' ? null : selectedTileId,
      keyboardActive,
      shortageSettlementIds,
      callouts,
      reducedMotion: isReducedMotion(),
    });
    renderPoliticsOverlay(ctx, viewport, camera, state, {
      selectedTileId,
      activeOverlay,
      tensionPreviewTileId: getTensionPreviewTileId(),
    });
    renderNetworkLinks(ctx, viewport, camera, state, {
      selectedRoadId,
      lastShipmentByRoad,
    });
    renderCount += 1;
  }

  function requestRender() {
    if (destroyed) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      if (!rafId) rafId = window.requestAnimationFrame(paintNow);
    } else {
      paintNow();
    }
  }

  function announce(message, assertive = false) {
    const target = assertive ? assertiveLive : politeLive;
    target.textContent = '';
    target.textContent = message;
  }

  function setFeedback(text, tone = 'info', durationMs = 4500) {
    feedback = { text, tone };
    if (feedbackTimer) clearTimeout(feedbackTimer);
    renderFeedback();
    announce(text, tone === 'error' || tone === 'shortage');
    if (durationMs > 0) {
      feedbackTimer = setTimeout(() => {
        feedback = null;
        renderFeedback();
      }, durationMs);
    }
  }

  function renderFeedback() {
    if (!feedback) {
      feedbackToast.hidden = true;
      feedbackToast.textContent = '';
      return;
    }
    feedbackToast.hidden = false;
    feedbackToast.setAttribute('data-tone', feedback.tone);
    feedbackToast.textContent = feedback.text;
  }

  function setCallouts(nextCallouts) {
    callouts = nextCallouts;
    if (calloutTimer) clearTimeout(calloutTimer);
    if (callouts.length > 0) {
      calloutTimer = setTimeout(() => {
        callouts = [];
        requestRender();
      }, 3600);
    }
    requestRender();
  }

  function computeAlert() {
    const p = state.politics;
    const starving = state.settlements.find(
      (s) => s.stock.food <= 0 || shortageSettlementIds.has(s.id)
    );
    if (starving) {
      return {
        label: `Shortage: ${starving.name}`,
        severity: 'danger',
        action: () => {
          settlementTab = 'priority';
          selectTile(starving.tile, { openSheet: true, focusControl: true });
        },
      };
    }

    if (p.trust <= 0) {
      return {
        label: `Trust 0 · ${p.neighborName}`,
        severity: 'danger',
        action: () => selectNeighbor({ openSheet: true, focusControl: true, tab: 'diplomacy' }),
      };
    }

    if (p.objective === 'achieved') {
      return {
        label: 'Accord achieved',
        severity: 'ok',
        action: () => setOverlay('secondary'),
      };
    }

    if (p.trust >= COMPACT_MIN_TRUST && p.compact === 'none') {
      return {
        label: 'Open Compact',
        severity: 'ok',
        action: () => selectNeighbor({ openSheet: true, focusControl: true, tab: 'diplomacy' }),
      };
    }

    return {
      label: `${p.neighborName.split(' ')[0]} · T${p.trust}/${MAX_TRUST}`,
      severity: 'info',
      action: () => selectNeighbor({ openSheet: true, focusControl: true, tab: 'diplomacy' }),
    };
  }

  let currentAlertAction = null;

  function renderHud() {
    const clock = formatClock(state.tick);
    clockEl.textContent = clock.short;
    clockEl.setAttribute('aria-label', clock.long);
    clockEl.setAttribute('title', clock.long);

    const totals = totalResources(state);
    const p = state.politics;
    const hasShortage =
      shortageSettlementIds.size > 0 || state.settlements.some((s) => s.stock.food <= 0);

    hudPills.food.value.textContent = String(totals.food);
    hudPills.food.pill.setAttribute('aria-label', `Food: ${totals.food}`);
    if (hasShortage) hudPills.food.pill.setAttribute('data-alert', 'danger');
    else hudPills.food.pill.removeAttribute('data-alert');

    hudPills.wood.value.textContent = String(totals.wood);
    hudPills.wood.pill.setAttribute('aria-label', `Wood: ${totals.wood}`);

    hudPills.trust.value.textContent = `${p.trust}/${MAX_TRUST}`;
    hudPills.trust.pill.setAttribute(
      'aria-label',
      `${p.neighborName} trust ${p.trust} of ${MAX_TRUST}, compact ${p.compact}`
    );
    hudPills.trust.pill.setAttribute('data-trust', trustTier(p.trust));

    const baseAlert = computeAlert();
    const alert = ext?.computeAlert ? ext.computeAlert(state, baseAlert, extApi) : baseAlert;
    currentAlertAction = alert ? alert.action : null;

    if (alert) {
      alertChipBtn.textContent = alert.label;
      alertChipBtn.setAttribute('data-severity', alert.severity);
      alertChipBtn.setAttribute('data-visible', 'true');
      alertChipBtn.setAttribute('aria-label', `Action: ${alert.label}`);
    } else {
      alertChipBtn.setAttribute('data-visible', 'false');
      alertChipBtn.removeAttribute('data-severity');
      alertChipBtn.textContent = '';
    }

    if (alert && (alert.severity === 'danger' || alert.severity === 'warn')) {
      mobileAlertBtn.hidden = false;
      mobileAlertBtn.setAttribute('data-severity', alert.severity);
      mobileAlertBtn.textContent = `⚠ ${alert.label}`;
      ledgerDot.hidden = false;
      ledgerDot.setAttribute('data-severity', alert.severity);
    } else {
      mobileAlertBtn.hidden = true;
      mobileAlertBtn.removeAttribute('data-severity');
      ledgerDot.hidden = chronicle.length === 0 && p.claims.length === 0 && state.network.roads.length === 0;
      ledgerDot.removeAttribute('data-severity');
    }

    if (ext?.syncHud) ext.syncHud(state, { clockEl, advanceBtn, api: extApi });

    if (guideDismissed || activeOverlay !== 'none') {
      guideBanner.hidden = true;
    } else {
      guideBanner.hidden = false;
      guideText.innerHTML = '';
      if (ext?.renderGuideContent) {
        ext.renderGuideContent(guideText, state, extApi);
      } else {
        const strong = document.createElement('strong');
        if (ext?.getGuideText) {
          const g = ext.getGuideText(state);
          strong.textContent = g.lead;
          guideText.append(strong, document.createTextNode(g.body));
        } else {
          const summary = getDiplomacySummary(state);
          strong.textContent = p.objective === 'achieved' ? 'Accord Sealed: ' : 'Border Accord: ';
          guideText.append(
            strong,
            document.createTextNode(
              p.objective === 'achieved'
                ? 'Review results in the Ledger or continue playing.'
                : `Tap ${p.neighborName} (or press B) for Diplomacy/Charter, or tap land to claim an outpost. ${summary.nextHint}`
            )
          );
        }
      }
    }
  }

  function renderNeighborSheet(focusControl = false) {
    const p = state.politics;
    const summary = getDiplomacySummary(state);
    const charter = summary.charter;

    contextSheet.hidden = false;
    contextSheet.setAttribute('aria-label', `${p.neighborName} diplomacy and charter`);
    contextSheet.innerHTML = '';

    const header = createEl('div', { class: 'aeon-sheet-header' });
    const titles = createEl('div', { class: 'aeon-sheet-titles' });
    const titleEl = createEl(
      'h2',
      { class: 'aeon-sheet-title', 'data-testid': 'neighbor-sheet-title' },
      p.neighborName
    );
    const statusRow = createEl('div', { class: 'aeon-road-status-row', 'data-testid': 'neighbor-status-row' });
    const trustBadge = createEl(
      'span',
      {
        class: 'aeon-trust-badge',
        'data-testid': 'neighbor-trust-badge',
        'data-tier': trustTier(p.trust),
      },
      `Trust ${p.trust}/${MAX_TRUST}`
    );
    const metaText = createEl(
      'span',
      { 'data-testid': 'neighbor-compact-text' },
      `${p.compact === 'open' ? 'Compact Open' : 'No Compact'} · ${charter.label} · ${p.tradedFood}/${ACCORD_TARGET_FOOD}F`
    );
    statusRow.append(trustBadge, metaText);
    titles.append(titleEl, statusRow);

    const closeBtn = createEl(
      'button',
      {
        type: 'button',
        class: 'aeon-btn aeon-btn-icon',
        'data-testid': 'close-sheet-btn',
        'aria-label': 'Close neighbor panel',
        title: 'Close (Escape)',
      },
      '×'
    );
    closeBtn.addEventListener('click', () => {
      closeOverlayAndRestoreFocus();
    });
    header.append(titles, closeBtn);
    contextSheet.appendChild(header);

    // Compact 2-tab switcher: Diplomacy | Charter
    const tabs = createEl('div', {
      class: 'aeon-sheet-tabs',
      role: 'tablist',
      'aria-label': `${p.neighborName} sections`,
    });
    const diploTabBtn = createEl(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'aeon-btn aeon-tab-btn',
        'data-testid': 'tab-diplomacy',
        'aria-selected': neighborTab === 'diplomacy' ? 'true' : 'false',
      },
      'Diplomacy'
    );
    const charterTabBtn = createEl(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'aeon-btn aeon-tab-btn',
        'data-testid': 'tab-charter',
        'aria-selected': neighborTab === 'charter' ? 'true' : 'false',
      },
      `Charter (${charter.label})`
    );
    diploTabBtn.addEventListener('click', () => {
      neighborTab = 'diplomacy';
      inlineError = '';
      renderContextSheet(false);
    });
    charterTabBtn.addEventListener('click', () => {
      neighborTab = 'charter';
      inlineError = '';
      renderContextSheet(true);
    });
    tabs.append(diploTabBtn, charterTabBtn);
    contextSheet.appendChild(tabs);

    if (neighborTab === 'charter') {
      const grid = createEl('div', {
        class: 'aeon-charter-grid',
        role: 'group',
        'aria-label': 'Choose realm charter',
      });
      let activeBtn = null;
      for (const chId of CHARTERS) {
        const info = CHARTER_INFO[chId];
        const active = p.charter === chId;
        const btn = createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-btn aeon-charter-btn',
            'data-testid': `charter-${chId}`,
            'aria-pressed': active ? 'true' : 'false',
          },
          info.label
        );
        btn.addEventListener('click', () => {
          dispatchCommand({ kind: 'charter', charter: chId });
        });
        if (active) activeBtn = btn;
        grid.appendChild(btn);
      }

      const notes = createEl('p', { class: 'aeon-charter-notes', 'data-testid': 'charter-tradeoff-notes' });
      const b1 = document.createElement('strong');
      b1.textContent = 'Council: ';
      const b2 = document.createElement('strong');
      b2.textContent = 'Stewards: ';
      notes.append(
        b1,
        document.createTextNode(CHARTER_INFO.council.summary),
        document.createElement('br'),
        b2,
        document.createTextNode(CHARTER_INFO.stewards.summary)
      );

      contextSheet.append(grid, notes);
      if (inlineError) {
        contextSheet.appendChild(
          createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
        );
      }
      if (focusControl && activeBtn) activeBtn.focus();
      return;
    }

    // Diplomacy tab: Acting town select + Aid / Compact / Trade buttons + concise Accord rationale
    if (state.settlements.length === 0) {
      contextSheet.appendChild(
        createEl('p', { class: 'aeon-water-note' }, 'Found a settlement first to send aid, sign a compact, or trade.')
      );
      if (focusControl) closeBtn.focus();
      return;
    }

    if (!state.settlements.some((s) => s.id === draftDiplomacyTownId)) {
      const best = findBestDiplomacyTown(state);
      draftDiplomacyTownId = best ? best.id : state.settlements[0].id;
    }

    const nTile = state.tiles[p.neighborTile];
    const townSelect = createEl('select', {
      class: 'aeon-select',
      'data-testid': 'diplomacy-town-select',
      'aria-label': `Acting town for ${p.neighborName} diplomacy`,
    });
    for (const s of state.settlements) {
      const dist = manhattan(state.tiles[s.tile], nTile);
      const opt = createEl(
        'option',
        { value: s.id },
        `${s.name} · d${dist} · F${s.stock.food} W${s.stock.wood} K${s.stock.knowledge}`
      );
      if (s.id === draftDiplomacyTownId) opt.selected = true;
      townSelect.appendChild(opt);
    }
    townSelect.addEventListener('change', () => {
      draftDiplomacyTownId = townSelect.value;
      inlineError = '';
    });

    const actions = createEl('div', {
      class: 'aeon-diplomacy-actions',
      role: 'group',
      'aria-label': `Diplomatic actions with ${p.neighborName}`,
    });

    const aidBtn = createEl(
      'button',
      {
        type: 'button',
        class: `aeon-btn aeon-diplomacy-btn${p.trust < COMPACT_MIN_TRUST ? ' aeon-btn-primary' : ''}`,
        'data-testid': 'diplomacy-aid-btn',
        'aria-label': `Send aid: ${charter.aidFoodCost} food for +1 trust`,
      },
      `Aid (${charter.aidFoodCost}F)`
    );
    aidBtn.addEventListener('click', () => {
      dispatchCommand({ kind: 'aid', town: townSelect.value });
    });

    const compactBtn = createEl(
      'button',
      {
        type: 'button',
        class: `aeon-btn aeon-diplomacy-btn${p.trust >= COMPACT_MIN_TRUST && p.compact === 'none' ? ' aeon-btn-primary' : ''}`,
        'data-testid': 'diplomacy-compact-btn',
        'aria-label': p.compact === 'open' ? 'Compact is already open' : 'Open compact: requires trust 3 and 1 knowledge',
      },
      p.compact === 'open' ? 'Open ✓' : 'Compact'
    );
    compactBtn.addEventListener('click', () => {
      dispatchCommand({ kind: 'compact', town: townSelect.value });
    });

    const tradeBtn = createEl(
      'button',
      {
        type: 'button',
        class: `aeon-btn aeon-diplomacy-btn${p.compact === 'open' && p.tradedFood < ACCORD_TARGET_FOOD ? ' aeon-btn-primary' : ''}`,
        'data-testid': 'diplomacy-trade-btn',
        'aria-label': 'Trade 2 food for 1 ore',
      },
      'Trade 2F→1O'
    );
    tradeBtn.addEventListener('click', () => {
      dispatchCommand({ kind: 'trade-food', town: townSelect.value });
    });

    actions.append(aidBtn, compactBtn, tradeBtn);

    const hint = createEl(
      'p',
      { class: 'aeon-road-rationale', 'data-testid': 'diplomacy-rationale' },
      summary.nextHint
    );

    contextSheet.append(townSelect, actions, hint);

    if (inlineError) {
      contextSheet.appendChild(
        createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
      );
    }

    if (focusControl) aidBtn.focus();
  }

  function renderRoadSheet(focusControl = false) {
    const road = state.network.roads.find((r) => r.id === selectedRoadId);
    if (!road) {
      activeOverlay = 'none';
      selectedRoadId = null;
      contextSheet.hidden = true;
      contextSheet.innerHTML = '';
      return;
    }

    const fromName = townName(state, road.from);
    const toName = townName(state, road.to);
    const statusInfo =
      (ext?.getRoadStatusOverride && ext.getRoadStatusOverride(road, state)) ||
      getRoadStatus(road, state, lastShipmentByRoad.get(road.id));

    contextSheet.hidden = false;
    contextSheet.setAttribute('aria-label', `Supply line ${fromName} to ${toName}`);
    contextSheet.innerHTML = '';

    const header = createEl('div', { class: 'aeon-sheet-header' });
    const titles = createEl('div', { class: 'aeon-sheet-titles' });
    titles.append(
      createEl('h2', { class: 'aeon-sheet-title', 'data-testid': 'road-sheet-title' }, `${fromName} → ${toName}`),
      (() => {
        const row = createEl('div', { class: 'aeon-road-status-row', 'data-testid': 'road-status-row' });
        row.append(
          createEl(
            'span',
            { class: 'aeon-status-badge', 'data-testid': 'road-status-badge', 'data-status': statusInfo.status },
            statusInfo.label
          ),
          createEl('span', { 'data-testid': 'road-capacity-text' }, `Cap ${road.capacity}/season · Last sent ${road.lastSent}`)
        );
        return row;
      })()
    );

    const closeBtn = createEl(
      'button',
      {
        type: 'button',
        class: 'aeon-btn aeon-btn-icon',
        'data-testid': 'close-sheet-btn',
        'aria-label': 'Close supply line panel',
        title: 'Close (Escape)',
      },
      '×'
    );
    closeBtn.addEventListener('click', () => {
      selectedRoadId = null;
      closeOverlayAndRestoreFocus();
    });
    header.append(titles, closeBtn);
    contextSheet.appendChild(header);

    contextSheet.appendChild(
      createEl('p', { class: 'aeon-road-rationale', 'data-testid': 'road-rationale' }, statusInfo.rationale)
    );
    contextSheet.appendChild(createEl('p', { class: 'aeon-priority-label' }, 'Shipped Commodity'));

    const grid = createEl('div', {
      class: 'aeon-commodity-grid',
      role: 'group',
      'aria-label': `Commodity for ${fromName} to ${toName}`,
    });
    let activeBtn = null;
    for (const res of TRADED_RESOURCES) {
      const pressed = road.resource === res;
      const btn = createEl(
        'button',
        {
          type: 'button',
          class: 'aeon-btn aeon-commodity-btn',
          'data-testid': `road-commodity-${res}`,
          'aria-pressed': pressed ? 'true' : 'false',
        },
        RESOURCE_META[res].label
      );
      btn.addEventListener('click', () => {
        dispatchCommand({ kind: 'road-resource', road: road.id, resource: res });
      });
      if (pressed) activeBtn = btn;
      grid.appendChild(btn);
    }
    contextSheet.appendChild(grid);

    if (inlineError) {
      contextSheet.appendChild(
        createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
      );
    }
    if (focusControl && activeBtn) activeBtn.focus();
  }

  function renderContextSheet(focusControl = false) {
    const prevActive =
      typeof document !== 'undefined' && contextSheet.contains(document.activeElement)
        ? document.activeElement.getAttribute('data-testid')
        : null;

    const restoreInnerFocus = () => {
      if (focusControl || !prevActive || contextSheet.hidden) return;
      const same = contextSheet.querySelector(`[data-testid="${prevActive}"]`);
      const fallback = same || contextSheet.querySelector('[data-testid="close-sheet-btn"]');
      if (fallback && typeof fallback.focus === 'function') fallback.focus();
    };

    if (activeOverlay === 'extension' && ext?.renderOverlay) {
      ext.renderOverlay(contextSheet, extApi, focusControl);
      restoreInnerFocus();
      return;
    }
    if (activeOverlay === 'neighbor') {
      renderNeighborSheet(focusControl);
      restoreInnerFocus();
      return;
    }
    if (activeOverlay === 'road') {
      renderRoadSheet(focusControl);
      restoreInnerFocus();
      return;
    }
    if (activeOverlay !== 'context' || selectedTileId === null) {
      contextSheet.hidden = true;
      contextSheet.innerHTML = '';
      return;
    }

    if (selectedTileId === state.politics.neighborTile) {
      activeOverlay = 'neighbor';
      renderNeighborSheet(focusControl);
      restoreInnerFocus();
      return;
    }

    const tile = state.tiles[selectedTileId];
    if (!tile) {
      contextSheet.hidden = true;
      return;
    }

    const settlement = state.settlements.find((s) => s.tile === tile.id) || null;
    const claim = state.politics.claims.find((c) => c.tile === tile.id) || null;

    contextSheet.hidden = false;
    contextSheet.setAttribute('aria-label', settlement ? `${settlement.name} actions` : 'Selected tile actions');
    contextSheet.innerHTML = '';

    const header = createEl('div', { class: 'aeon-sheet-header' });
    const titles = createEl('div', { class: 'aeon-sheet-titles' });
    const titleEl = createEl(
      'h2',
      { class: 'aeon-sheet-title', 'data-testid': 'sheet-title' },
      settlement
        ? settlement.name
        : claim
          ? `Outpost (${tile.x}, ${tile.y})`
          : `${capitalize(tile.terrain)} (${tile.x}, ${tile.y})`
    );
    const subtitleText = settlement
      ? `Pop ${settlement.population} · Labor ${settlement.labor} · Housing ${settlement.housing}`
      : claim
        ? `Claimed by ${townName(state, claim.town)} · ${capitalize(tile.terrain)}`
        : `${capitalize(tile.climate)} · Fertility ${tile.fertility}%`;
    titles.append(titleEl, createEl('p', { class: 'aeon-sheet-subtitle' }, subtitleText));

    const closeBtn = createEl(
      'button',
      {
        type: 'button',
        class: 'aeon-btn aeon-btn-icon',
        'data-testid': 'close-sheet-btn',
        'aria-label': 'Close tile panel',
        title: 'Close (Escape)',
      },
      '×'
    );
    closeBtn.addEventListener('click', () => {
      closeOverlayAndRestoreFocus();
    });
    header.append(titles, closeBtn);
    contextSheet.appendChild(header);

    // 1. Settlement sheet (Priority | Supply Line tabs)
    if (settlement) {
      const strip = createEl('div', { class: 'aeon-stock-strip', 'aria-label': 'Settlement reserves' });
      const shown = ['food', 'wood', 'ore', 'tools'];
      if (settlement.stock.knowledge > 0) shown.push('knowledge');
      for (const res of shown) {
        strip.appendChild(
          createEl(
            'span',
            {
              class: 'aeon-stock-chip',
              'data-alert': res === 'food' && settlement.stock.food <= 0 ? 'danger' : undefined,
            },
            `${capitalize(res)} ${settlement.stock[res]}`
          )
        );
      }
      contextSheet.appendChild(strip);

      if (ext?.renderSettlementForecast) {
        const forecastEl = ext.renderSettlementForecast(settlement, state, extApi);
        if (forecastEl) contextSheet.appendChild(forecastEl);
      }

      const otherTowns = state.settlements.filter((s) => s.id !== settlement.id);
      const connectedRoads = state.network.roads.filter(
        (r) => r.from === settlement.id || r.to === settlement.id
      );

      if (otherTowns.length > 0) {
        const tabs = createEl('div', {
          class: 'aeon-sheet-tabs',
          role: 'tablist',
          'aria-label': `${settlement.name} sections`,
        });
        const priorityTabBtn = createEl(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'aeon-btn aeon-tab-btn',
            'data-testid': 'tab-priority',
            'aria-selected': settlementTab === 'priority' ? 'true' : 'false',
          },
          'Priority'
        );
        const supplyTabBtn = createEl(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'aeon-btn aeon-tab-btn',
            'data-testid': 'tab-supply',
            'aria-selected': settlementTab === 'supply' ? 'true' : 'false',
          },
          connectedRoads.length > 0 ? `Supply (${connectedRoads.length})` : 'Supply Line'
        );
        priorityTabBtn.addEventListener('click', () => {
          settlementTab = 'priority';
          inlineError = '';
          renderContextSheet(false);
        });
        supplyTabBtn.addEventListener('click', () => {
          settlementTab = 'supply';
          inlineError = '';
          renderContextSheet(true);
        });
        tabs.append(priorityTabBtn, supplyTabBtn);
        contextSheet.appendChild(tabs);
      } else {
        settlementTab = 'priority';
      }

      if (settlementTab === 'supply' && otherTowns.length > 0) {
        if (draftOriginId !== settlement.id || !otherTowns.some((t) => t.id === draftDestId)) {
          draftOriginId = settlement.id;
          draftDestId = otherTowns[0].id;
          draftResource = settlement.stock.ore > 0 ? 'ore' : 'food';
        }

        const form = createEl('form', { class: 'aeon-road-form', 'data-testid': 'road-connect-form' });
        const selectRow = createEl('div', { class: 'aeon-road-select-row' });

        const destSelect = createEl('select', {
          class: 'aeon-select',
          'data-testid': 'road-dest-select',
          'aria-label': `Destination town from ${settlement.name}`,
        });
        for (const other of otherTowns) {
          const dist = manhattan(state.tiles[settlement.tile], state.tiles[other.tile]);
          const opt = createEl('option', { value: other.id }, `→ ${other.name} · d${dist}`);
          if (other.id === draftDestId) opt.selected = true;
          destSelect.appendChild(opt);
        }
        destSelect.addEventListener('change', () => {
          draftDestId = destSelect.value;
          inlineError = '';
        });

        const resSelect = createEl('select', {
          class: 'aeon-select',
          'data-testid': 'road-resource-select',
          'aria-label': 'Supply line commodity',
        });
        for (const res of TRADED_RESOURCES) {
          const opt = createEl('option', { value: res }, RESOURCE_META[res].label);
          if (res === draftResource) opt.selected = true;
          resSelect.appendChild(opt);
        }
        resSelect.addEventListener('change', () => {
          draftResource = resSelect.value;
          inlineError = '';
        });

        selectRow.append(destSelect, resSelect);
        const actionRow = createEl('div', { class: 'aeon-road-action-row' });
        actionRow.appendChild(
          createEl(
            'button',
            { type: 'submit', class: 'aeon-btn aeon-btn-primary', 'data-testid': 'road-connect-btn' },
            'Connect'
          )
        );
        if (connectedRoads.length > 0) {
          const inspectBtn = createEl(
            'button',
            { type: 'button', class: 'aeon-btn', 'data-testid': 'inspect-town-road-btn' },
            connectedRoads.length === 1 ? 'Inspect Link' : `Links (${connectedRoads.length})`
          );
          inspectBtn.addEventListener('click', () => {
            selectRoad(connectedRoads[0].id, { openSheet: true, focusControl: true });
          });
          actionRow.appendChild(inspectBtn);
        }
        form.append(selectRow, actionRow);
        if (inlineError) {
          form.appendChild(
            createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
          );
        }
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const outcome = dispatchCommand({
            kind: 'road-connect',
            from: settlement.id,
            to: destSelect.value,
            resource: resSelect.value,
          });
          if (outcome.ok) {
            const created = outcome.state.network.roads.find(
              (r) => r.from === settlement.id && r.to === destSelect.value
            );
            if (created) selectRoad(created.id, { openSheet: true, focusControl: true });
          }
        });
        contextSheet.appendChild(form);
        if (focusControl) destSelect.focus();
        else restoreInnerFocus();
        return;
      }

      const grid = createEl('div', {
        class: 'aeon-priority-grid',
        role: 'group',
        'aria-label': `Priority for ${settlement.name}`,
      });
      let firstFocusTarget = null;
      for (const pr of PRIORITIES) {
        const active = settlement.priority === pr.id;
        const btn = createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-btn aeon-priority-btn',
            'data-testid': `priority-${pr.id}`,
            'aria-pressed': active ? 'true' : 'false',
          },
          pr.label
        );
        btn.addEventListener('click', () => {
          dispatchCommand({ kind: 'priority', settlement: settlement.id, priority: pr.id });
        });
        if (active) firstFocusTarget = btn;
        grid.appendChild(btn);
      }
      contextSheet.appendChild(grid);
      if (inlineError) {
        contextSheet.appendChild(
          createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
        );
      }
      if (focusControl && firstFocusTarget) firstFocusTarget.focus();
      else restoreInnerFocus();
      return;
    }

    // 2. Existing Border Outpost claim tile
    if (claim) {
      const distNeighbor = manhattan(tile, state.tiles[state.politics.neighborTile]);
      contextSheet.appendChild(
        createEl(
          'p',
          { class: 'aeon-water-note', 'data-testid': 'claimed-tile-note' },
          `Explicit V3 border outpost (${state.politics.claims.length}/${MAX_CLAIMS} claims · d${distNeighbor} from ${state.politics.neighborName}). Founding on a claimed tile is refused.`
        )
      );
      if (focusControl) closeBtn.focus();
      else restoreInnerFocus();
      return;
    }

    // 3. Water tile
    if (tile.terrain === 'water') {
      contextSheet.appendChild(
        createEl(
          'p',
          { class: 'aeon-water-note', 'data-testid': 'water-note' },
          'Coastal water cannot be settled or claimed. Select land, a town, or the neighbor polity.'
        )
      );
      if (focusControl) closeBtn.focus();
      else restoreInnerFocus();
      return;
    }

    // 4. Unsettled, unclaimed land tile -> compact Claim Outpost | Found Town tabs (when towns exist)
    const canOfferClaim =
      state.settlements.length > 0 &&
      (tile.terrain === 'plain' || tile.terrain === 'forest' || tile.terrain === 'hill');

    if (canOfferClaim) {
      const tabs = createEl('div', {
        class: 'aeon-sheet-tabs',
        role: 'tablist',
        'aria-label': 'Land tile actions',
      });
      const claimTabBtn = createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-btn aeon-tab-btn',
          'data-testid': 'tab-claim',
          'aria-selected': landTab === 'claim' ? 'true' : 'false',
        },
        'Claim Outpost'
      );
      const foundTabBtn = createEl(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'aeon-btn aeon-tab-btn',
          'data-testid': 'tab-found',
          'aria-selected': landTab === 'found' ? 'true' : 'false',
        },
        'Found Town'
      );
      claimTabBtn.addEventListener('click', () => {
        landTab = 'claim';
        inlineError = '';
        renderContextSheet(true);
        requestRender();
      });
      foundTabBtn.addEventListener('click', () => {
        landTab = 'found';
        inlineError = '';
        renderContextSheet(true);
        requestRender();
      });
      tabs.append(claimTabBtn, foundTabBtn);
      contextSheet.appendChild(tabs);
    } else {
      landTab = 'found';
    }

    if (canOfferClaim && landTab === 'claim') {
      if (!state.settlements.some((s) => s.id === draftClaimTownId)) {
        const best = findBestClaimTown(state, tile.id);
        draftClaimTownId = best ? best.id : state.settlements[0].id;
      }

      const assess = getClaimAssessment(state, tile.id, draftClaimTownId);
      const form = createEl('form', { class: 'aeon-road-form', 'data-testid': 'claim-border-form' });
      const row = createEl('div', { class: 'aeon-claim-row' });

      const townSelect = createEl('select', {
        class: 'aeon-select',
        'data-testid': 'claim-town-select',
        'aria-label': 'Claiming town',
      });
      for (const s of state.settlements) {
        const d = manhattan(state.tiles[s.tile], tile);
        const opt = createEl('option', { value: s.id }, `${s.name} · d${d}`);
        if (s.id === draftClaimTownId) opt.selected = true;
        townSelect.appendChild(opt);
      }
      townSelect.addEventListener('change', () => {
        draftClaimTownId = townSelect.value;
        inlineError = '';
        renderContextSheet(false);
        requestRender();
      });

      const claimBtn = createEl(
        'button',
        {
          type: 'submit',
          class: 'aeon-btn aeon-btn-primary',
          'data-testid': 'claim-submit-btn',
        },
        `Claim · ${assess.woodCost}W`
      );
      row.append(townSelect, claimBtn);

      const trustNote = createEl(
        'p',
        {
          class: 'aeon-trust-consequence',
          'data-testid': 'claim-trust-consequence',
          'data-tone': assess.trustTone,
        },
        `${assess.trustImpact} · ${assess.eligibilityNote}`
      );

      form.append(row, trustNote);
      if (inlineError) {
        form.appendChild(
          createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
        );
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        dispatchCommand({ kind: 'claim-border', town: townSelect.value, tile: tile.id });
      });

      contextSheet.appendChild(form);
      if (focusControl) claimBtn.focus();
      else restoreInnerFocus();
      return;
    }

    // Found Town tab
    if (draftTileId !== tile.id) {
      draftTileId = tile.id;
      draftName = suggestSettlementName(tile.id, state);
    }

    const form = createEl('form', { class: 'aeon-found-form', 'data-testid': 'found-form' });
    const row = createEl('div', { class: 'aeon-found-row' });
    const nameInput = createEl('input', {
      type: 'text',
      class: 'aeon-input',
      'data-testid': 'found-name-input',
      'aria-label': 'Settlement name',
      placeholder: 'Settlement name',
      maxlength: '32',
      autocomplete: 'off',
    });
    nameInput.value = draftName;
    nameInput.addEventListener('input', () => {
      draftName = nameInput.value;
      if (inlineError) {
        inlineError = '';
        const errNode = contextSheet.querySelector('[data-testid="sheet-error"]');
        if (errNode) errNode.remove();
      }
    });
    const foundBtn = createEl(
      'button',
      { type: 'submit', class: 'aeon-btn aeon-btn-primary', 'data-testid': 'found-submit-btn' },
      'Found'
    );
    row.append(nameInput, foundBtn);
    form.appendChild(row);
    if (inlineError) {
      form.appendChild(
        createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
      );
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      dispatchCommand({ kind: 'found', tile: tile.id, name: nameInput.value });
    });
    contextSheet.appendChild(form);
    if (focusControl) nameInput.focus();
    else restoreInnerFocus();
  }

  function renderSecondaryPanel() {
    if (activeOverlay !== 'secondary') {
      secondaryPanel.hidden = true;
      ledgerBtn.setAttribute('aria-expanded', 'false');
      return;
    }

    secondaryPanel.hidden = false;
    ledgerBtn.setAttribute('aria-expanded', 'true');
    secondaryBody.innerHTML = '';

    const p = state.politics;
    const charter = CHARTER_INFO[p.charter] || CHARTER_INFO.council;
    const totals = totalResources(state);

    if (mode === 'mock') {
      secondaryBody.appendChild(
        createEl(
          'p',
          { class: 'aeon-mock-notice', 'data-testid': 'secondary-mock-notice' },
          ext?.mockNoticeText
            ? ext.mockNoticeText(mockLabel)
            : `${mockLabel}: runs on the typed M4 contract fixture (StateV3 / PortV3) and is not the integrated V3 engine or gameplay rules.`
        )
      );
    }

    if (ext?.renderLedgerSection) {
      const extSec = ext.renderLedgerSection(state, extApi);
      if (extSec) secondaryBody.appendChild(extSec);
    }

    // Border Accord Overview
    const accordSec = createEl('section', { class: 'aeon-panel-section' });
    accordSec.appendChild(createEl('h3', { class: 'aeon-panel-heading' }, 'Border Accord'));
    const statsGrid = createEl('div', { class: 'aeon-stats-grid' });
    const stats = [
      ['Accord Goal', p.objective === 'achieved' ? 'Accord Achieved' : 'Border Accord'],
      ['Neighbor & Trust', `${p.neighborName} · ${p.trust}/${MAX_TRUST}`],
      ['Compact & Charter', `${p.compact === 'open' ? 'Open' : 'None'} · ${charter.label}`],
      ['Claims & Traded', `${p.claims.length}/${MAX_CLAIMS} claims · ${p.tradedFood}/${ACCORD_TARGET_FOOD}F`],
      ['Food / Wood / Ore', `${totals.food} / ${totals.wood} / ${totals.ore}`],
      ['Tools / Know · Tick', `${totals.tools} / ${totals.knowledge} · T${state.tick}`],
    ];
    for (const [k, v] of stats) {
      const card = createEl('div', { class: 'aeon-stat-card' });
      card.append(createEl('span', {}, k), createEl('strong', {}, v));
      statsGrid.appendChild(card);
    }
    accordSec.appendChild(statsGrid);

    const openNeighborBtn = createEl(
      'button',
      { type: 'button', class: 'aeon-btn', 'data-testid': 'ledger-open-neighbor-btn' },
      `Inspect ${p.neighborName} (Diplomacy & Charter)`
    );
    openNeighborBtn.addEventListener('click', () => {
      selectNeighbor({ openSheet: true, focusControl: true, tab: 'diplomacy' });
    });
    accordSec.appendChild(openNeighborBtn);
    secondaryBody.appendChild(accordSec);

    // Outpost Claims
    const claimsSec = createEl('section', { class: 'aeon-panel-section' });
    claimsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Outpost Claims (${p.claims.length}/${MAX_CLAIMS})`)
    );
    if (p.claims.length === 0) {
      claimsSec.appendChild(
        createEl(
          'p',
          { class: 'aeon-water-note' },
          'No border outposts claimed yet. Tap an unclaimed land tile 2–3 steps from a town.'
        )
      );
    } else {
      const list = createEl('ul', { class: 'aeon-settlement-list', 'data-testid': 'ledger-claim-list' });
      for (const c of p.claims) {
        const t = state.tiles[c.tile];
        const distN = t ? manhattan(t, state.tiles[p.neighborTile]) : '?';
        const li = createEl('li');
        const btn = createEl('button', {
          type: 'button',
          class: 'aeon-btn aeon-settlement-row-btn',
          'data-testid': `ledger-claim-${c.tile}`,
        });
        btn.append(
          createEl('span', {}, `${townName(state, c.town)} outpost (${t ? `${t.x},${t.y}` : c.tile})`),
          createEl('span', {}, `d${distN} to neighbor`)
        );
        btn.addEventListener('click', () => {
          selectTile(c.tile, { openSheet: true, focusControl: true });
        });
        li.appendChild(btn);
        list.appendChild(li);
      }
      claimsSec.appendChild(list);
    }
    secondaryBody.appendChild(claimsSec);

    // Supply Lines
    const roadsSec = createEl('section', { class: 'aeon-panel-section' });
    roadsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Supply Lines (${state.network.roads.length}/${NETWORK_MAX_ROADS})`)
    );
    if (state.network.roads.length === 0) {
      roadsSec.appendChild(
        createEl('p', { class: 'aeon-water-note' }, 'No supply lines yet. Tap a town → Supply Line to connect towns.')
      );
    } else {
      const list = createEl('ul', { class: 'aeon-settlement-list', 'data-testid': 'ledger-road-list' });
      for (const r of state.network.roads) {
        const st = getRoadStatus(r, state, lastShipmentByRoad.get(r.id));
        const li = createEl('li');
        const btn = createEl('button', {
          type: 'button',
          class: 'aeon-btn aeon-settlement-row-btn',
          'data-testid': `ledger-road-${r.id}`,
        });
        btn.append(
          createEl('span', {}, `${townName(state, r.from)} → ${townName(state, r.to)}`),
          createEl('span', {}, `${RESOURCE_META[r.resource].label} ${r.lastSent}/${r.capacity} · ${st.label}`)
        );
        btn.addEventListener('click', () => {
          selectRoad(r.id, { openSheet: true, focusControl: true });
        });
        li.appendChild(btn);
        list.appendChild(li);
      }
      roadsSec.appendChild(list);
    }
    secondaryBody.appendChild(roadsSec);

    // Settlements
    const townsSec = createEl('section', { class: 'aeon-panel-section' });
    townsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Settlements (${state.settlements.length})`)
    );
    const townList = createEl('ul', { class: 'aeon-settlement-list' });
    for (const s of state.settlements) {
      const li = createEl('li');
      const btn = createEl('button', {
        type: 'button',
        class: 'aeon-btn aeon-settlement-row-btn',
        'data-testid': `ledger-settlement-${s.id}`,
      });
      btn.append(
        createEl('span', {}, `${s.name} · ${capitalize(s.priority)}`),
        createEl('span', {}, `F:${s.stock.food} W:${s.stock.wood} O:${s.stock.ore}`)
      );
      btn.addEventListener('click', () => {
        settlementTab = 'priority';
        selectTile(s.tile, { openSheet: true, focusControl: true });
      });
      li.appendChild(btn);
      townList.appendChild(li);
    }
    townsSec.appendChild(townList);
    secondaryBody.appendChild(townsSec);

    // Chronicle
    const eventsSec = createEl('section', { class: 'aeon-panel-section' });
    eventsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Event Chronicle (${chronicle.length})`)
    );
    const evList = createEl('ul', { class: 'aeon-event-list', 'data-testid': 'event-chronicle' });
    if (chronicle.length === 0) {
      evList.appendChild(
        createEl('li', { class: 'aeon-event-item' }, 'No events yet. Send aid, claim an outpost, or advance a season.')
      );
    } else {
      for (const item of chronicle) {
        const li = createEl('li', { class: 'aeon-event-item', 'data-kind': item.kind });
        li.append(
          createEl('span', { class: 'aeon-event-meta' }, `${formatClock(item.tick).short} · ${capitalize(item.kind)}`),
          document.createTextNode(item.text)
        );
        evList.appendChild(li);
      }
    }
    eventsSec.appendChild(evList);
    secondaryBody.appendChild(eventsSec);

    // Controls
    const helpSec = createEl('section', { class: 'aeon-panel-section' });
    helpSec.appendChild(createEl('h3', { class: 'aeon-panel-heading' }, 'Controls'));
    const helpList = createEl('ul', { class: 'aeon-help-list' });
    for (const tip of [
      'Tap the purple heraldic shield (or press B) for Neighbor Diplomacy & Charter.',
      'Tap an unclaimed land tile 2–3 tiles from a town to Claim Outpost (trust consequences shown before claiming).',
      'Tap a town for Priority or Supply Lines; press R to cycle links, N to advance, L for Ledger, Escape to close.',
    ]) {
      helpList.appendChild(createEl('li', {}, tip));
    }
    helpSec.appendChild(helpList);
    if (guideDismissed) {
      const restoreBtn = createEl(
        'button',
        { type: 'button', class: 'aeon-btn', 'data-testid': 'restore-guide-btn' },
        'Show First-Step Guide'
      );
      restoreBtn.addEventListener('click', () => {
        guideDismissed = false;
        setOverlay('none');
      });
      helpSec.appendChild(restoreBtn);
    }
    secondaryBody.appendChild(helpSec);
  }

  function closeOverlayAndRestoreFocus() {
    const returnEl = lastFocusReturnEl;
    lastFocusReturnEl = null;
    setOverlay('none');
    if (
      returnEl &&
      returnEl.isConnected &&
      shell.contains(returnEl) &&
      !returnEl.closest('[hidden]') &&
      typeof returnEl.focus === 'function'
    ) {
      returnEl.focus();
    } else {
      mapStage.focus();
    }
  }

  function setOverlay(nextOverlay, focusControl = false) {
    if (activeOverlay === 'none' && nextOverlay !== 'none' && typeof document !== 'undefined') {
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        shell.contains(active) &&
        !contextSheet.contains(active) &&
        !secondaryPanel.contains(active)
      ) {
        lastFocusReturnEl = active;
      } else {
        lastFocusReturnEl = mapStage;
      }
    }
    if (nextOverlay === 'none') {
      lastFocusReturnEl = null;
    }
    activeOverlay = nextOverlay;
    shell.setAttribute('data-aeon-overlay', activeOverlay);
    if (
      activeOverlay !== 'context' &&
      activeOverlay !== 'road' &&
      activeOverlay !== 'neighbor' &&
      activeOverlay !== 'extension'
    ) {
      inlineError = '';
    }
    if (activeOverlay !== 'road') selectedRoadId = null;
    renderHud();
    renderContextSheet(focusControl);
    renderSecondaryPanel();
    requestRender();
  }

  function selectNeighbor(opts = {}) {
    const nTile = state.tiles[state.politics.neighborTile];
    if (nTile) {
      selectedTileId = nTile.id;
      camera = panToTile(
        camera,
        nTile.x,
        nTile.y,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
    }
    selectedRoadId = null;
    inlineError = '';
    if (opts.tab === 'charter' || opts.tab === 'diplomacy') neighborTab = opts.tab;
    const p = state.politics;
    announce(
      `${p.neighborName}, Trust ${p.trust} of ${MAX_TRUST}, Compact ${p.compact}, Charter ${p.charter}`,
      false
    );
    if (opts.openSheet !== false) {
      setOverlay('neighbor', Boolean(opts.focusControl));
    } else {
      requestRender();
    }
  }

  function selectTile(tileId, opts = {}) {
    const tile = state.tiles[tileId];
    if (!tile) return;

    if (tile.id === state.politics.neighborTile) {
      selectNeighbor({ openSheet: opts.openSheet !== false, focusControl: Boolean(opts.focusControl) });
      return;
    }

    selectedTileId = tile.id;
    selectedRoadId = null;
    inlineError = '';
    camera = panToTile(
      camera,
      tile.x,
      tile.y,
      viewport.width,
      viewport.height,
      state.config.width,
      state.config.height
    );

    const settlement = state.settlements.find((s) => s.tile === tile.id);
    const claim = state.politics.claims.find((c) => c.tile === tile.id);

    if (!settlement && !claim && state.settlements.length > 0) {
      const best = findBestClaimTown(state, tile.id);
      draftClaimTownId = best ? best.id : state.settlements[0].id;
      const assess = getClaimAssessment(state, tile.id, draftClaimTownId);
      landTab = assess.validDistance && assess.validTerrain && !assess.occupiedOrOwned ? 'claim' : 'found';
    }

    const summary = settlement
      ? `${settlement.name}, Food ${settlement.stock.food}, Wood ${settlement.stock.wood}, Ore ${settlement.stock.ore}`
      : claim
        ? `Border outpost claimed by ${townName(state, claim.town)} at ${tile.x}, ${tile.y}`
        : `${capitalize(tile.terrain)} tile at ${tile.x}, ${tile.y}, fertility ${tile.fertility}%`;
    announce(summary, false);

    if (opts.openSheet) {
      setOverlay('context', Boolean(opts.focusControl));
    } else {
      if (activeOverlay === 'context') renderContextSheet(false);
      requestRender();
    }
  }

  function selectRoad(roadId, opts = {}) {
    const road = state.network.roads.find((r) => r.id === roadId);
    if (!road) return;
    selectedRoadId = road.id;
    inlineError = '';
    const st = getRoadStatus(road, state, lastShipmentByRoad.get(road.id));
    announce(
      `Supply line ${townName(state, road.from)} to ${townName(state, road.to)}, ${RESOURCE_META[road.resource].label}, ${st.label}`,
      false
    );
    if (opts.openSheet !== false) {
      setOverlay('road', Boolean(opts.focusControl));
    } else {
      requestRender();
    }
  }

  function handleStateUpdate(nextState, events) {
    const prevTick = state.tick;
    const prevPolitics = state.politics;
    const cmd = pendingCommand;
    pendingCommand = null;
    state = nextState;

    const newShortages = new Set();
    for (const s of state.settlements) {
      if (s.stock.food <= 0) newShortages.add(s.id);
    }

    const nextCallouts = [];
    let primaryFeedback = null;

    for (const ev of events) {
      const extDesc = ext?.describeEvent ? ext.describeEvent(ev, state) : null;
      const text = extDesc || describeEventV3(ev, state);
      chronicle.unshift({ tick: ev.tick, kind: ev.kind, text });
      if (chronicle.length > 90) chronicle.length = 90;

      const extHandled = ext?.onEvent ? ext.onEvent(ev, state, text) : null;
      if (extHandled) {
        if (extHandled.feedback) primaryFeedback = extHandled.feedback;
        if (extHandled.callout) nextCallouts.push(extHandled.callout);
      } else if (ev.kind === 'accord-achieved') {
        primaryFeedback = { text, tone: 'success' };
        nextCallouts.push({ tileId: state.politics.neighborTile, text: 'Border Accord!', tone: 'success' });
      } else if (ev.kind === 'relation') {
        const isTension = ev.action === 'tension';
        primaryFeedback = { text, tone: isTension ? 'shortage' : 'success' };
        nextCallouts.push({
          tileId: state.politics.neighborTile,
          text: isTension
            ? `Trust ${ev.trust}/${MAX_TRUST}`
            : ev.action === 'compact'
              ? 'Compact Open!'
              : ev.action === 'trade'
                ? '+1 Ore'
                : `+1 Trust (${ev.trust}/${MAX_TRUST})`,
          tone: isTension ? 'shortage' : 'success',
        });
      } else if (ev.kind === 'border-claimed') {
        if (!primaryFeedback) primaryFeedback = { text, tone: 'success' };
        nextCallouts.push({ tileId: ev.tile, text: 'Outpost!', tone: 'success' });
      } else if (ev.kind === 'charter-changed') {
        if (!primaryFeedback) primaryFeedback = { text, tone: 'info' };
      } else if (ev.kind === 'shipment') {
        lastShipmentByRoad.set(ev.road, ev);
        const dest = state.settlements.find((s) => s.id === ev.to);
        if (ev.amount > 0) {
          if (!primaryFeedback) primaryFeedback = { text, tone: 'success' };
          if (dest) nextCallouts.push({ tileId: dest.tile, text: `+${ev.amount} ${capitalize(ev.resource)}`, tone: 'success' });
        } else if (!primaryFeedback) {
          primaryFeedback = { text, tone: 'info' };
        }
      } else if (ev.kind === 'migration') {
        primaryFeedback = { text, tone: 'shortage' };
      } else if (ev.kind === 'network-goal') {
        primaryFeedback = { text, tone: 'success' };
      } else if (ev.kind === 'shortage') {
        newShortages.add(ev.settlement);
        primaryFeedback = { text, tone: 'shortage' };
      } else if (ev.kind === 'founded' || ev.kind === 'objective') {
        if (!primaryFeedback) primaryFeedback = { text, tone: 'success' };
      } else if (!primaryFeedback) {
        primaryFeedback = { text, tone: 'info' };
      }
    }

    shortageSettlementIds = newShortages;

    // Synthesize clear feedback when mock fixture omits events on M4/M3 actions
    if (primaryFeedback) {
      setFeedback(primaryFeedback.text, primaryFeedback.tone);
    } else if (cmd && cmd.kind === 'charter') {
      const info = CHARTER_INFO[state.politics.charter] || CHARTER_INFO.council;
      const text = `Charter set to ${info.label} (${info.summary}).`;
      chronicle.unshift({ tick: state.tick, kind: 'charter-changed', text });
      setFeedback(text, 'info');
    } else if (cmd && cmd.kind === 'aid') {
      const text = `${townName(state, cmd.town)} sent aid to ${state.politics.neighborName} (Trust ${state.politics.trust}/${MAX_TRUST}).`;
      chronicle.unshift({ tick: state.tick, kind: 'relation', text });
      nextCallouts.push({
        tileId: state.politics.neighborTile,
        text: `Trust ${state.politics.trust}/${MAX_TRUST}`,
        tone: 'success',
      });
      setFeedback(text, 'success');
    } else if (cmd && cmd.kind === 'compact') {
      const text = `Compact opened with ${state.politics.neighborName}! Trade 2 Food → 1 Ore unlocked.`;
      chronicle.unshift({ tick: state.tick, kind: 'relation', text });
      nextCallouts.push({ tileId: state.politics.neighborTile, text: 'Compact Open!', tone: 'success' });
      setFeedback(text, 'success');
    } else if (cmd && cmd.kind === 'trade-food') {
      const achievedNow = prevPolitics.objective !== 'achieved' && state.politics.objective === 'achieved';
      const text = achievedNow
        ? `Border Accord achieved! (${state.politics.tradedFood}/${ACCORD_TARGET_FOOD} food traded).`
        : `${townName(state, cmd.town)} shipped 2 Food (${state.politics.tradedFood}/${ACCORD_TARGET_FOOD} traded).`;
      chronicle.unshift({ tick: state.tick, kind: achievedNow ? 'accord-achieved' : 'relation', text });
      nextCallouts.push({
        tileId: state.politics.neighborTile,
        text: achievedNow ? 'Border Accord!' : `${state.politics.tradedFood}/${ACCORD_TARGET_FOOD}F`,
        tone: 'success',
      });
      setFeedback(text, 'success');
    } else if (cmd && cmd.kind === 'road-connect') {
      const text = `Connected ${townName(state, cmd.from)} → ${townName(state, cmd.to)} (${capitalize(cmd.resource)}).`;
      chronicle.unshift({ tick: state.tick, kind: 'road', text });
      setFeedback(text, 'success');
    } else if (cmd && cmd.kind === 'road-resource') {
      const road = state.network.roads.find((r) => r.id === cmd.road);
      const label = road ? `${townName(state, road.from)} → ${townName(state, road.to)}` : cmd.road;
      const text = `Updated ${label} to ${capitalize(cmd.resource)}.`;
      chronicle.unshift({ tick: state.tick, kind: 'road', text });
      setFeedback(text, 'info');
    } else if (state.tick !== prevTick || (cmd && cmd.kind === 'advance')) {
      const clock = formatClock(state.tick);
      const text = `Season advanced · ${clock.long}`;
      chronicle.unshift({ tick: state.tick, kind: 'advance', text });
      setFeedback(text, 'info');
    }

    if (chronicle.length > 90) chronicle.length = 90;
    if (nextCallouts.length > 0) setCallouts(nextCallouts);

    inlineError = '';
    renderHud();
    if (
      activeOverlay === 'context' ||
      activeOverlay === 'neighbor' ||
      activeOverlay === 'road' ||
      activeOverlay === 'extension'
    ) {
      renderContextSheet(false);
    }
    if (activeOverlay === 'secondary') renderSecondaryPanel();
    requestRender();
  }

  function dispatchCommand(command) {
    pendingCommand = command;
    const outcome = port.dispatch(command);
    if (!outcome.ok) {
      pendingCommand = null;
      inlineError = outcome.message;
      setFeedback(outcome.message, 'error');
      if (
        activeOverlay === 'context' ||
        activeOverlay === 'neighbor' ||
        activeOverlay === 'road' ||
        activeOverlay === 'extension'
      ) {
        renderContextSheet(false);
      }
      return outcome;
    }
    return outcome;
  }

  const unsubscribe = port.subscribe((nextState, events) => {
    if (destroyed) return;
    handleStateUpdate(nextState, events);
  });

  // Button handlers
  advanceBtn.addEventListener('click', () => dispatchCommand({ kind: 'advance' }));
  zoomInBtn.addEventListener('click', () => {
    camera = zoomCameraAt(
      camera,
      1.25,
      viewport.width / 2,
      viewport.height / 2,
      viewport.width,
      viewport.height,
      state.config.width,
      state.config.height
    );
    requestRender();
  });
  zoomOutBtn.addEventListener('click', () => {
    camera = zoomCameraAt(
      camera,
      0.8,
      viewport.width / 2,
      viewport.height / 2,
      viewport.width,
      viewport.height,
      state.config.width,
      state.config.height
    );
    requestRender();
  });
  fitBtn.addEventListener('click', () => {
    camera = fitCamera(viewport.width, viewport.height, state.config.width, state.config.height);
    requestRender();
  });
  ledgerBtn.addEventListener('click', () => {
    if (activeOverlay === 'secondary') {
      closeOverlayAndRestoreFocus();
    } else {
      setOverlay('secondary');
      secondaryCloseBtn.focus();
    }
  });
  secondaryCloseBtn.addEventListener('click', () => {
    closeOverlayAndRestoreFocus();
  });
  guideDismissBtn.addEventListener('click', () => {
    guideDismissed = true;
    renderHud();
    mapStage.focus();
  });
  alertChipBtn.addEventListener('click', () => {
    if (currentAlertAction) currentAlertAction();
  });
  mobileAlertBtn.addEventListener('click', () => {
    if (currentAlertAction) currentAlertAction();
  });

  // Pointer & Multi-Touch Pan / Pinch-Zoom / Tap-Select
  const activePointers = new Map();
  let dragStart = null;
  let didDrag = false;
  let pinchOccurred = false;
  let lastPinch = null;

  function getCanvasLocalPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function pinchMetrics() {
    const pts = Array.from(activePointers.values());
    return {
      dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
      midX: (pts[0].x + pts[1].x) / 2,
      midY: (pts[0].y + pts[1].y) / 2,
    };
  }

  function hitTestNeighborOrSettlement(px, py) {
    const hitR = Math.max(16, camera.tilePx * 0.34);
    const nTile = state.tiles[state.politics.neighborTile];
    if (nTile) {
      const nPos = tileToScreen(nTile.x, nTile.y, camera, viewport.width, viewport.height);
      if (Math.hypot(px - (nPos.x + nPos.size * 0.5), py - (nPos.y + nPos.size * 0.44)) <= hitR) {
        return { kind: 'neighbor', tileId: nTile.id };
      }
    }
    for (const s of state.settlements) {
      const tile = state.tiles[s.tile];
      if (!tile) continue;
      const pos = tileToScreen(tile.x, tile.y, camera, viewport.width, viewport.height);
      if (Math.hypot(px - (pos.x + pos.size * 0.5), py - (pos.y + pos.size * 0.46)) <= hitR) {
        return { kind: 'settlement', tileId: s.tile };
      }
    }
    return null;
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    keyboardActive = false;
    const pt = getCanvasLocalPoint(e);
    activePointers.set(e.pointerId, pt);
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture failures
      }
    }
    if (activePointers.size === 1) {
      dragStart = { x: pt.x, y: pt.y, lastX: pt.x, lastY: pt.y };
      didDrag = false;
      pinchOccurred = false;
      lastPinch = null;
    } else if (activePointers.size === 2) {
      didDrag = true;
      pinchOccurred = true;
      dragStart = null;
      lastPinch = pinchMetrics();
      canvas.classList.add('is-panning');
    }
  }

  function onPointerMove(e) {
    if (!activePointers.has(e.pointerId)) return;
    const pt = getCanvasLocalPoint(e);
    activePointers.set(e.pointerId, pt);

    if (activePointers.size === 2 && lastPinch) {
      const next = pinchMetrics();
      if (lastPinch.dist > 4 && next.dist > 4) {
        camera = zoomCameraAt(
          camera,
          next.dist / lastPinch.dist,
          next.midX,
          next.midY,
          viewport.width,
          viewport.height,
          state.config.width,
          state.config.height
        );
      }
      const panDx = next.midX - lastPinch.midX;
      const panDy = next.midY - lastPinch.midY;
      if (panDx !== 0 || panDy !== 0) {
        camera = panCameraBy(
          camera,
          panDx,
          panDy,
          viewport.width,
          viewport.height,
          state.config.width,
          state.config.height
        );
      }
      lastPinch = next;
      requestRender();
      return;
    }

    if (activePointers.size === 1 && dragStart) {
      if (!didDrag && Math.hypot(pt.x - dragStart.x, pt.y - dragStart.y) >= 8) {
        didDrag = true;
        canvas.classList.add('is-panning');
      }
      if (didDrag) {
        camera = panCameraBy(
          camera,
          pt.x - dragStart.lastX,
          pt.y - dragStart.lastY,
          viewport.width,
          viewport.height,
          state.config.width,
          state.config.height
        );
        dragStart.lastX = pt.x;
        dragStart.lastY = pt.y;
        requestRender();
      }
    }
  }

  function onPointerUpOrCancel(e) {
    const wasTracked = activePointers.has(e.pointerId);
    const pt = getCanvasLocalPoint(e);
    activePointers.delete(e.pointerId);
    canvas.classList.remove('is-panning');

    if (activePointers.size < 2) lastPinch = null;
    if (activePointers.size === 1) {
      const remaining = Array.from(activePointers.values())[0];
      dragStart = { x: remaining.x, y: remaining.y, lastX: remaining.x, lastY: remaining.y };
      return;
    }

    const shouldTap = wasTracked && e.type === 'pointerup' && !didDrag && !pinchOccurred;
    dragStart = null;
    didDrag = false;
    pinchOccurred = false;

    if (shouldTap) {
      const markerHit = hitTestNeighborOrSettlement(pt.x, pt.y);
      if (markerHit) {
        if (markerHit.kind === 'neighbor') selectNeighbor({ openSheet: true, focusControl: false });
        else selectTile(markerHit.tileId, { openSheet: true, focusControl: false });
        return;
      }

      const hitRoad = hitTestRoad(pt.x, pt.y, state, camera, viewport);
      if (hitRoad) {
        selectRoad(hitRoad.id, { openSheet: true, focusControl: false });
        return;
      }

      const hitTile = screenToTile(
        pt.x,
        pt.y,
        camera,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
      if (hitTile) {
        selectTile(hitTile.id, { openSheet: true, focusControl: false });
      } else if (activeOverlay !== 'none') {
        closeOverlayAndRestoreFocus();
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const pt = getCanvasLocalPoint(e);
    camera = zoomCameraAt(
      camera,
      e.deltaY < 0 ? 1.15 : 0.87,
      pt.x,
      pt.y,
      viewport.width,
      viewport.height,
      state.config.width,
      state.config.height
    );
    requestRender();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // Keyboard navigation & shortcuts (Arrows, Enter, B=Neighbor/Border Accord, R=Roads, N=Advance, L=Ledger)
  function onKeyDown(e) {
    if (destroyed) return;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (activeEl && activeEl !== document.body && !shell.contains(activeEl)) return;

    const targetTag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const inFormField = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';

    if (e.key === 'Escape') {
      if (activeOverlay !== 'none') {
        e.preventDefault();
        closeOverlayAndRestoreFocus();
      }
      return;
    }

    if (inFormField) return;

    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomInBtn.click();
      return;
    }
    if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomOutBtn.click();
      return;
    }
    if (e.key === '0' || e.key === 'Home') {
      e.preventDefault();
      fitBtn.click();
      return;
    }
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      dispatchCommand({ kind: 'advance' });
      return;
    }
    if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      ledgerBtn.click();
      return;
    }
    if (ext?.onKeyDown && ext.onKeyDown(e, extApi)) {
      keyboardActive = true;
      return;
    }

    if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      keyboardActive = true;
      selectNeighbor({ openSheet: true, focusControl: true });
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      keyboardActive = true;
      const roads = state.network.roads;
      if (roads.length === 0) {
        setFeedback('No supply lines yet. Select a town and open Supply Line.', 'info');
        return;
      }
      const idx = selectedRoadId ? roads.findIndex((r) => r.id === selectedRoadId) : -1;
      selectRoad(roads[(idx + 1) % roads.length].id, { openSheet: true, focusControl: true });
      return;
    }

    const dirs = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      w: [0, -1],
      W: [0, -1],
      s: [0, 1],
      S: [0, 1],
      a: [-1, 0],
      A: [-1, 0],
      d: [1, 0],
      D: [1, 0],
    };

    if (dirs[e.key] && activeOverlay !== 'secondary') {
      e.preventDefault();
      keyboardActive = true;
      const [dx, dy] = dirs[e.key];
      const gw = state.config.width;
      const gh = state.config.height;
      let curX;
      let curY;
      if (selectedTileId === null) {
        const startTile = state.tiles[state.politics.neighborTile] || state.tiles[0];
        curX = startTile ? startTile.x : 0;
        curY = startTile ? startTile.y : 0;
      } else {
        const cur = state.tiles[selectedTileId];
        curX = Math.max(0, Math.min(gw - 1, cur.x + dx));
        curY = Math.max(0, Math.min(gh - 1, cur.y + dy));
      }
      const nextId = curY * gw + curX;
      if (nextId === state.politics.neighborTile) {
        selectedTileId = nextId;
        if (activeOverlay === 'context' || activeOverlay === 'neighbor') {
          selectNeighbor({ openSheet: true, focusControl: false });
        } else {
          announce(`${state.politics.neighborName}, Trust ${state.politics.trust}/${MAX_TRUST}`, false);
          requestRender();
        }
      } else {
        selectTile(nextId, { openSheet: activeOverlay === 'context' || activeOverlay === 'neighbor', focusControl: false });
      }
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && e.target === mapStage) {
      e.preventDefault();
      keyboardActive = true;
      if (selectedTileId === null || selectedTileId === state.politics.neighborTile) {
        selectNeighbor({ openSheet: true, focusControl: true });
      } else {
        setOverlay('context', true);
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', onKeyDown);
  }

  let resizeObserver = null;
  let lastOrientationLandscape =
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false;
  function onResize() {
    if (destroyed) return;
    const nextLandscape = typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : lastOrientationLandscape;
    const orientationChanged = nextLandscape !== lastOrientationLandscape;
    lastOrientationLandscape = nextLandscape;
    syncCanvasSize();
    if (orientationChanged && selectedTileId !== null) {
      const t = state.tiles[selectedTileId];
      if (t) {
        camera = panToTile(
          camera,
          t.x,
          t.y,
          viewport.width,
          viewport.height,
          state.config.width,
          state.config.height
        );
      }
    }
    renderHud();
    requestRender();
  }
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mapStage);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', onResize);
    }
  }

  renderHud();
  syncCanvasSize();
  paintNow();

  const baseHandle = {
    destroy() {
      destroyed = true;
      unsubscribe();
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      if (feedbackTimer) clearTimeout(feedbackTimer);
      if (calloutTimer) clearTimeout(calloutTimer);
      if (resizeObserver) resizeObserver.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onResize);
        if (window.visualViewport && typeof window.visualViewport.removeEventListener === 'function') {
          window.visualViewport.removeEventListener('resize', onResize);
        }
      }
      if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('wheel', onWheel);
      root.innerHTML = '';
    },
    getUiState() {
      const baseUi = {
        mode,
        camera: { ...camera },
        viewport: { ...viewport },
        selectedTileId,
        selectedRoadId,
        settlementTab,
        landTab,
        neighborTab,
        activeOverlay,
        guideDismissed,
        reducedMotion: isReducedMotion(),
        renderCount,
        chronicleCount: chronicle.length,
        state,
      };
      return ext?.getExtraUiState ? { ...baseUi, ...ext.getExtraUiState() } : baseUi;
    },
    selectTile,
    selectNeighbor,
    selectRoad,
    setOverlay,
    fitView() {
      camera = fitCamera(viewport.width, viewport.height, state.config.width, state.config.height);
      requestRender();
    },
    zoomBy(factor) {
      camera = zoomCameraAt(
        camera,
        factor,
        viewport.width / 2,
        viewport.height / 2,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
      requestRender();
    },
    panBy(dxPx, dyPx) {
      camera = panCameraBy(
        camera,
        dxPx,
        dyPx,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
      requestRender();
    },
    tileToClientPoint(tileId) {
      const tile = state.tiles[tileId];
      if (!tile) return null;
      const rect = canvas.getBoundingClientRect();
      const pos = tileToScreen(tile.x, tile.y, camera, viewport.width, viewport.height);
      return {
        x: rect.left + pos.x + pos.size / 2,
        y: rect.top + pos.y + pos.size / 2,
      };
    },
    roadToClientPoint(roadId) {
      const road = state.network.roads.find((r) => r.id === roadId);
      if (!road) return null;
      const geom = getRoadGeometry(road, state, camera, viewport);
      if (!geom) return null;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + geom.mid.x,
        y: rect.top + geom.mid.y,
      };
    },
  };

  return ext?.extendHandle ? ext.extendHandle(baseHandle, extApi) : baseHandle;
}
