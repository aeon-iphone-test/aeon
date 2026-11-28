// AEON M1 Playable Map-First Full-Screen Shell (dependency-free, GamePort-injected)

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

const SEASONS = [
  { short: 'Spr', long: 'Spring' },
  { short: 'Sum', long: 'Summer' },
  { short: 'Aut', long: 'Autumn' },
  { short: 'Win', long: 'Winter' },
];

const PRIORITIES = [
  { id: 'food', label: 'Food', hint: 'Build reserves' },
  { id: 'growth', label: 'Growth', hint: 'Expand pop' },
  { id: 'industry', label: 'Industry', hint: 'Materials' },
  { id: 'knowledge', label: 'Knowledge', hint: 'Research' },
];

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

function suggestSettlementName(tileId, state) {
  const used = new Set(state.settlements.map((s) => s.name.toLowerCase()));
  for (let offset = 0; offset < SUGGESTED_NAMES.length; offset++) {
    const candidate = SUGGESTED_NAMES[(tileId + offset) % SUGGESTED_NAMES.length];
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `Outpost ${state.settlements.length + 1}`;
}

function findFirstBuildableTile(state) {
  const occupied = new Set(state.settlements.map((s) => s.tile));
  let best = null;
  for (const tile of state.tiles) {
    if (tile.terrain === 'water' || occupied.has(tile.id)) continue;
    if (!best || tile.fertility > best.fertility) best = tile;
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

function describeEvent(ev, state) {
  const town = state.settlements.find((s) => s.id === ev.settlement);
  const name = town ? town.name : ev.settlement;
  if (ev.kind === 'founded') return `Founded ${name}.`;
  if (ev.kind === 'priority') {
    const p = town ? capitalize(town.priority) : 'updated';
    return `${name} priority set to ${p}.`;
  }
  if (ev.kind === 'stock') {
    const res = capitalize(ev.resource || 'stock');
    const sign = (ev.delta || 0) >= 0 ? '+' : '';
    return `${name}: ${sign}${ev.delta ?? 0} ${res}.`;
  }
  if (ev.kind === 'shortage') {
    const res = capitalize(ev.resource || 'food');
    return `${res} shortage in ${name}!`;
  }
  if (ev.kind === 'objective') return `Objective achieved: Early Town (${name})!`;
  return `${ev.kind} (${name})`;
}

/**
 * Mount the dependency-free AEON map-first full-screen shell onto a DOM container.
 *
 * @param {HTMLElement} container
 * @param {import('../contracts.mts').GamePort} port
 * @param {{ mode?: 'live' | 'mock', mockLabel?: string, showGuide?: boolean }} [options]
 */
export function mountShell(container, port, options = {}) {
  if (!container) throw new Error('mountShell requires a container element.');
  if (
    !port ||
    typeof port.getState !== 'function' ||
    typeof port.dispatch !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountShell requires a valid GamePort implementation.');
  }

  const mode = options.mode === 'mock' ? 'mock' : 'live';
  const mockLabel = options.mockLabel || 'Mock fixture preview';

  let state = port.getState();
  let viewport = { width: 320, height: 420 };
  let camera = fitCamera(viewport.width, viewport.height, state.config.width, state.config.height);
  let hasFittedInitialViewport = false;
  let selectedTileId = null;
  let activeOverlay = 'none'; // 'none' | 'context' | 'secondary'
  let guideDismissed = options.showGuide === false;
  let keyboardActive = false;
  let inlineError = '';
  let draftName = '';
  let draftTileId = null;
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
  /** @type {Array<{ tick: number, kind: string, text: string }>} */
  let chronicle = [];

  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  function isReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  // Clear container and build landmark DOM structure
  container.innerHTML = '';

  const shell = createEl('div', {
    class: 'aeon-shell',
    'data-aeon-mode': mode,
    'data-aeon-overlay': 'none',
  });

  // Live regions for screen readers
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

  // 1. Minimal Top HUD (<header>)
  const hud = createEl('header', { class: 'aeon-hud', role: 'banner', 'aria-label': 'Civilization status' });

  const clockGroup = createEl('div', { class: 'aeon-hud-clock-group' });
  const clockEl = createEl('span', { class: 'aeon-clock', 'data-testid': 'hud-clock' });
  clockGroup.appendChild(clockEl);

  const mockBadge = createEl(
    'span',
    {
      class: 'aeon-mock-badge',
      'data-testid': 'mock-badge',
      title: `${mockLabel} — not integrated simulation`,
      'aria-label': `${mockLabel} — not integrated simulation`,
      hidden: mode !== 'mock',
    },
    'MOCK'
  );
  clockGroup.appendChild(mockBadge);

  const resourcesEl = createEl('div', { class: 'aeon-resources', 'aria-label': 'Primary resources' });
  const resPills = {};
  for (const res of ['food', 'wood', 'stone']) {
    const pill = createEl('div', { class: 'aeon-res-pill', 'data-testid': `res-${res}` });
    const dot = createEl('span', { class: 'aeon-res-dot', 'data-res': res, 'aria-hidden': 'true' });
    const shortLabel = createEl('span', { class: 'aeon-res-short', 'aria-hidden': 'true' }, res[0].toUpperCase());
    const label = createEl('span', { class: 'aeon-res-label', 'aria-hidden': 'true' }, capitalize(res));
    const value = createEl('span', { class: 'aeon-res-val' }, '0');
    pill.append(dot, shortLabel, label, value);
    resourcesEl.appendChild(pill);
    resPills[res] = { pill, value };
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
      'aria-label': 'Open ledger and event log',
      'aria-expanded': 'false',
      title: 'Ledger & Event Log (L)',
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
    'aria-label': 'World map. Use arrow keys to move tile cursor, Enter to inspect, plus and minus to zoom.',
  });

  const canvas = createEl('canvas', {
    class: 'aeon-map-canvas',
    'data-testid': 'map-canvas',
    'aria-hidden': 'true',
  });
  mapStage.appendChild(canvas);

  // Stage banners: dismissible guide + urgent narrow-screen alert + feedback toast
  const stageBanners = createEl('div', { class: 'aeon-stage-banners' });

  const guideBanner = createEl('div', {
    class: 'aeon-guide-banner',
    'data-testid': 'guide-banner',
    role: 'region',
    'aria-label': 'First objective guide',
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

  // Single Contextual Sheet (bottom sheet in portrait, side overlay in landscape; never scrolls)
  const contextSheet = createEl('aside', {
    class: 'aeon-context-sheet',
    'data-testid': 'context-sheet',
    role: 'region',
    'aria-label': 'Selected tile actions',
    hidden: true,
  });
  mapStage.appendChild(contextSheet);

  // Single Secondary Panel (Ledger & Event Log; ONLY internally scrollable surface)
  const secondaryPanel = createEl('aside', {
    class: 'aeon-secondary-panel',
    'data-testid': 'secondary-panel',
    role: 'region',
    'aria-label': 'World ledger and event log',
    hidden: true,
  });
  const secondaryHeader = createEl('div', { class: 'aeon-secondary-header' });
  const secondaryTitle = createEl('h2', { class: 'aeon-sheet-title' }, 'Ledger & Chronicle');
  const secondaryCloseBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'aeon-btn aeon-btn-icon',
      'data-testid': 'close-ledger-btn',
      'aria-label': 'Close ledger',
      title: 'Close ledger (Escape)',
    },
    '×'
  );
  secondaryHeader.append(secondaryTitle, secondaryCloseBtn);
  const secondaryBody = createEl('div', {
    class: 'aeon-secondary-body',
    'data-testid': 'secondary-scroll-body',
    tabindex: '0',
    'aria-label': 'Ledger details',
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

  dock.append(zoomGroup, advanceBtn);
  shell.append(politeLive, assertiveLive, hud, mapStage, dock);
  container.appendChild(shell);

  // Canvas rendering (strictly demand-driven, idle painter stops completely)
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

  function paintNow() {
    rafId = 0;
    if (destroyed || !ctx) return;
    syncCanvasSize();
    renderMap(ctx, viewport, camera, state, {
      selectedTileId,
      keyboardActive,
      shortageSettlementIds,
      callouts,
      reducedMotion: isReducedMotion(),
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

  // Feedback & announcement helpers
  function announce(message, assertive = false) {
    const target = assertive ? assertiveLive : politeLive;
    target.textContent = '';
    // Reassign text so assistive tech announces repeated messages cleanly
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

  // Actionable alert calculation
  function computeAlert() {
    const starving = state.settlements.find(
      (s) => s.stock.food <= 0 || shortageSettlementIds.has(s.id)
    );
    if (starving) {
      return {
        label: `Shortage: ${starving.name}`,
        severity: 'danger',
        action: () => {
          selectTile(starving.tile, { openSheet: true, focusControl: true });
        },
      };
    }
    if (state.objective === 'achieved') {
      return {
        label: 'Early Town reached',
        severity: 'ok',
        action: () => setOverlay('secondary'),
      };
    }
    if (state.settlements.length === 0) {
      return {
        label: 'Found 1st town',
        severity: 'info',
        action: () => {
          const site = findFirstBuildableTile(state);
          if (site) selectTile(site.id, { openSheet: true, focusControl: true });
        },
      };
    }
    return null;
  }

  let currentAlertAction = null;

  function renderHud() {
    const clock = formatClock(state.tick);
    clockEl.textContent = clock.short;
    clockEl.setAttribute('aria-label', clock.long);
    clockEl.setAttribute('title', clock.long);

    const totals = totalResources(state);
    const hasShortage =
      shortageSettlementIds.size > 0 || state.settlements.some((s) => s.stock.food <= 0);

    for (const res of ['food', 'wood', 'stone']) {
      resPills[res].value.textContent = String(totals[res]);
      resPills[res].pill.setAttribute('aria-label', `${capitalize(res)}: ${totals[res]}`);
      if (res === 'food' && hasShortage) {
        resPills[res].pill.setAttribute('data-alert', 'danger');
      } else {
        resPills[res].pill.removeAttribute('data-alert');
      }
    }

    const alert = computeAlert();
    currentAlertAction = alert ? alert.action : null;

    if (alert) {
      alertChipBtn.textContent = alert.label;
      alertChipBtn.setAttribute('data-severity', alert.severity);
      alertChipBtn.setAttribute('data-visible', 'true');
      alertChipBtn.setAttribute('aria-label', `Alert: ${alert.label}`);
    } else {
      alertChipBtn.setAttribute('data-visible', 'false');
      alertChipBtn.removeAttribute('data-severity');
      alertChipBtn.textContent = '';
    }

    // On narrow portrait screens, surface urgent shortage directly as a 44px actionable button
    if (alert && alert.severity === 'danger') {
      mobileAlertBtn.hidden = false;
      mobileAlertBtn.textContent = `⚠ ${alert.label} — Tap to inspect`;
      ledgerDot.hidden = false;
      ledgerDot.setAttribute('data-severity', 'danger');
    } else {
      mobileAlertBtn.hidden = true;
      ledgerDot.hidden = chronicle.length === 0;
      ledgerDot.removeAttribute('data-severity');
    }

    // Dismissible guide banner
    if (guideDismissed || activeOverlay !== 'none') {
      guideBanner.hidden = true;
    } else {
      guideBanner.hidden = false;
      guideText.innerHTML = '';
      const strong = document.createElement('strong');
      if (state.objective === 'achieved') {
        strong.textContent = 'Early Town achieved. ';
        guideText.append(strong, document.createTextNode('Continue advancing or review the Ledger.'));
      } else if (state.settlements.length === 0) {
        strong.textContent = 'Step 1: ';
        guideText.append(strong, document.createTextNode('Select a land tile to found your first settlement.'));
      } else {
        strong.textContent = 'Step 2: ';
        guideText.append(
          strong,
          document.createTextNode('Select your town to set a priority, then Advance Season.')
        );
      }
    }
  }

  function renderContextSheet(focusControl = false) {
    if (activeOverlay !== 'context' || selectedTileId === null) {
      contextSheet.hidden = true;
      contextSheet.innerHTML = '';
      return;
    }

    const tile = state.tiles[selectedTileId];
    if (!tile) {
      contextSheet.hidden = true;
      return;
    }

    const settlement = state.settlements.find((s) => s.tile === tile.id) || null;
    contextSheet.hidden = false;
    contextSheet.innerHTML = '';

    const header = createEl('div', { class: 'aeon-sheet-header' });
    const titles = createEl('div', { class: 'aeon-sheet-titles' });
    const titleEl = createEl(
      'h2',
      { class: 'aeon-sheet-title', 'data-testid': 'sheet-title' },
      settlement ? settlement.name : `${capitalize(tile.terrain)} (${tile.x}, ${tile.y})`
    );
    const subtitleText = settlement
      ? `Pop ${settlement.population} · Labor ${settlement.labor} · Housing ${settlement.housing}`
      : `${capitalize(tile.climate)} · Fertility ${tile.fertility}%`;
    const subtitleEl = createEl('p', { class: 'aeon-sheet-subtitle' }, subtitleText);
    titles.append(titleEl, subtitleEl);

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
      setOverlay('none');
      mapStage.focus();
    });
    header.append(titles, closeBtn);
    contextSheet.appendChild(header);

    if (settlement) {
      // Stock strip
      const strip = createEl('div', { class: 'aeon-stock-strip', 'aria-label': 'Settlement reserves' });
      const shownResources = ['food', 'wood', 'stone'];
      for (const extra of ['ore', 'tools', 'knowledge']) {
        if (settlement.stock[extra] > 0) shownResources.push(extra);
      }
      for (const res of shownResources) {
        const chip = createEl(
          'span',
          {
            class: 'aeon-stock-chip',
            'data-alert': res === 'food' && settlement.stock.food <= 0 ? 'danger' : undefined,
          },
          `${capitalize(res)} ${settlement.stock[res]}`
        );
        strip.appendChild(chip);
      }
      contextSheet.appendChild(strip);

      const label = createEl('p', { class: 'aeon-priority-label' }, 'Settlement Priority');
      const grid = createEl('div', {
        class: 'aeon-priority-grid',
        role: 'group',
        'aria-label': `Priority for ${settlement.name}`,
      });

      let firstFocusTarget = null;
      for (const p of PRIORITIES) {
        const active = settlement.priority === p.id;
        const btn = createEl(
          'button',
          {
            type: 'button',
            class: 'aeon-btn aeon-priority-btn',
            'data-testid': `priority-${p.id}`,
            'aria-pressed': active ? 'true' : 'false',
          },
          p.label
        );
        btn.addEventListener('click', () => {
          dispatchCommand({ kind: 'priority', settlement: settlement.id, priority: p.id });
        });
        if (active) firstFocusTarget = btn;
        grid.appendChild(btn);
      }
      contextSheet.append(label, grid);

      if (inlineError) {
        contextSheet.appendChild(
          createEl('p', { class: 'aeon-inline-error', role: 'alert', 'data-testid': 'sheet-error' }, inlineError)
        );
      }

      if (focusControl && firstFocusTarget) firstFocusTarget.focus();
      return;
    }

    if (tile.terrain === 'water') {
      const note = createEl(
        'p',
        { class: 'aeon-water-note', 'data-testid': 'water-note' },
        'Coastal water cannot be settled. Select a land tile to found a settlement.'
      );
      contextSheet.appendChild(note);
      if (focusControl) closeBtn.focus();
      return;
    }

    // Buildable land tile: Found Settlement form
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
      {
        type: 'submit',
        class: 'aeon-btn aeon-btn-primary',
        'data-testid': 'found-submit-btn',
      },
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

    if (mode === 'mock') {
      const notice = createEl(
        'p',
        { class: 'aeon-mock-notice', 'data-testid': 'secondary-mock-notice' },
        `${mockLabel}: this standalone view runs on the deterministic M1 contract fixture and is not the integrated simulation.`
      );
      secondaryBody.appendChild(notice);
    }

    // Civilization overview
    const civ = state.civilizations[0];
    const totals = totalResources(state);
    const overviewSec = createEl('section', { class: 'aeon-panel-section' });
    overviewSec.appendChild(createEl('h3', { class: 'aeon-panel-heading' }, 'Civilization'));
    const statsGrid = createEl('div', { class: 'aeon-stats-grid' });
    const stats = [
      ['Name', civ ? civ.name : 'Unknown'],
      ['Era', civ ? capitalize(civ.era) : 'Foundation'],
      ['Objective', state.objective === 'achieved' ? 'Early Town Achieved' : 'Reach Early Town'],
      ['Tick / Rev', `${state.tick} / ${state.revision}`],
      ['Food / Wood / Stone', `${totals.food} / ${totals.wood} / ${totals.stone}`],
      ['Ore / Tools / Know', `${totals.ore} / ${totals.tools} / ${totals.knowledge}`],
    ];
    for (const [k, v] of stats) {
      const card = createEl('div', { class: 'aeon-stat-card' });
      card.append(createEl('span', {}, k), createEl('strong', {}, v));
      statsGrid.appendChild(card);
    }
    overviewSec.appendChild(statsGrid);
    secondaryBody.appendChild(overviewSec);

    // Settlements list
    const townsSec = createEl('section', { class: 'aeon-panel-section' });
    townsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Settlements (${state.settlements.length})`)
    );
    if (state.settlements.length === 0) {
      townsSec.appendChild(
        createEl('p', { class: 'aeon-water-note' }, 'No settlements founded yet. Select a land tile on the map.')
      );
    } else {
      const list = createEl('ul', { class: 'aeon-settlement-list' });
      for (const s of state.settlements) {
        const li = createEl('li');
        const btn = createEl('button', {
          type: 'button',
          class: 'aeon-btn aeon-settlement-row-btn',
          'data-testid': `ledger-settlement-${s.id}`,
        });
        btn.append(
          createEl('span', {}, `${s.name} · ${capitalize(s.priority)}`),
          createEl('span', {}, `Food ${s.stock.food} · Pop ${s.population}`)
        );
        btn.addEventListener('click', () => {
          selectTile(s.tile, { openSheet: true, focusControl: true });
        });
        li.appendChild(btn);
        list.appendChild(li);
      }
      townsSec.appendChild(list);
    }
    secondaryBody.appendChild(townsSec);

    // Event Chronicle
    const eventsSec = createEl('section', { class: 'aeon-panel-section' });
    eventsSec.appendChild(
      createEl('h3', { class: 'aeon-panel-heading' }, `Event Chronicle (${chronicle.length})`)
    );
    const evList = createEl('ul', { class: 'aeon-event-list', 'data-testid': 'event-chronicle' });
    if (chronicle.length === 0) {
      evList.appendChild(
        createEl('li', { class: 'aeon-event-item' }, 'No events recorded yet. Found a town or advance a season.')
      );
    } else {
      for (const item of chronicle) {
        const li = createEl('li', { class: 'aeon-event-item', 'data-kind': item.kind });
        const clock = formatClock(item.tick);
        li.append(
          createEl('span', { class: 'aeon-event-meta' }, `${clock.short} · ${capitalize(item.kind)}`),
          document.createTextNode(item.text)
        );
        evList.appendChild(li);
      }
    }
    eventsSec.appendChild(evList);
    secondaryBody.appendChild(eventsSec);

    // Controls & Guide restore
    const helpSec = createEl('section', { class: 'aeon-panel-section' });
    helpSec.appendChild(createEl('h3', { class: 'aeon-panel-heading' }, 'Controls'));
    const helpList = createEl('ul', { class: 'aeon-help-list' });
    for (const tip of [
      'Drag with touch or pointer to pan the map; pinch or use + / − to zoom.',
      'Tap any tile to inspect, found a settlement, or switch settlement priority.',
      'Keyboard: Arrow keys move tile focus, Enter opens tile actions, N advances season, +/− zoom, 0 resets view, Escape closes panels.',
    ]) {
      helpList.appendChild(createEl('li', {}, tip));
    }
    helpSec.appendChild(helpList);

    if (guideDismissed) {
      const showGuideBtn = createEl(
        'button',
        { type: 'button', class: 'aeon-btn', 'data-testid': 'restore-guide-btn' },
        'Show First-Step Guide'
      );
      showGuideBtn.addEventListener('click', () => {
        guideDismissed = false;
        setOverlay('none');
      });
      helpSec.appendChild(showGuideBtn);
    }
    secondaryBody.appendChild(helpSec);
  }

  function setOverlay(nextOverlay, focusControl = false) {
    activeOverlay = nextOverlay;
    shell.setAttribute('data-aeon-overlay', activeOverlay);
    if (activeOverlay !== 'context') inlineError = '';
    renderHud();
    renderContextSheet(focusControl);
    renderSecondaryPanel();
    requestRender();
  }

  function selectTile(tileId, opts = {}) {
    const tile = state.tiles[tileId];
    if (!tile) return;
    selectedTileId = tile.id;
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
    const summary = settlement
      ? `${settlement.name}, ${capitalize(tile.terrain)} (${tile.x}, ${tile.y}), Priority ${settlement.priority}, Food ${settlement.stock.food}`
      : `${capitalize(tile.terrain)} tile at ${tile.x}, ${tile.y}, ${tile.climate}, fertility ${tile.fertility}%`;
    announce(summary, false);

    if (opts.openSheet) {
      setOverlay('context', Boolean(opts.focusControl));
    } else {
      if (activeOverlay === 'context') renderContextSheet(false);
      requestRender();
    }
  }

  function handleStateUpdate(nextState, events) {
    state = nextState;

    const newShortages = new Set();
    for (const s of state.settlements) {
      if (s.stock.food <= 0) newShortages.add(s.id);
    }

    const nextCallouts = [];
    let primaryFeedback = null;

    for (const ev of events) {
      const text = describeEvent(ev, state);
      chronicle.unshift({ tick: ev.tick, kind: ev.kind, text });
      if (chronicle.length > 60) chronicle.length = 60;

      const town = state.settlements.find((s) => s.id === ev.settlement);

      if (ev.kind === 'shortage') {
        newShortages.add(ev.settlement);
        primaryFeedback = { text, tone: 'shortage' };
        if (town) nextCallouts.push({ tileId: town.tile, text: 'Shortage!', tone: 'shortage' });
      } else if (ev.kind === 'objective') {
        primaryFeedback = { text, tone: 'success' };
        if (town) nextCallouts.push({ tileId: town.tile, text: 'Early Town!', tone: 'success' });
      } else if (ev.kind === 'founded') {
        if (!primaryFeedback) primaryFeedback = { text, tone: 'success' };
        if (town) nextCallouts.push({ tileId: town.tile, text: 'Founded!', tone: 'success' });
      } else if (ev.kind === 'priority') {
        if (!primaryFeedback) primaryFeedback = { text, tone: 'info' };
        if (town) {
          nextCallouts.push({ tileId: town.tile, text: capitalize(town.priority), tone: 'info' });
        }
      } else if (ev.kind === 'stock') {
        if (!primaryFeedback) primaryFeedback = { text, tone: (ev.delta || 0) >= 0 ? 'success' : 'info' };
        if (town) {
          const sign = (ev.delta || 0) >= 0 ? '+' : '';
          nextCallouts.push({
            tileId: town.tile,
            text: `${sign}${ev.delta ?? 0} ${capitalize(ev.resource || 'stock')}`,
            tone: (ev.delta || 0) >= 0 ? 'success' : 'info',
          });
        }
      }
    }

    shortageSettlementIds = newShortages;

    if (primaryFeedback) {
      setFeedback(primaryFeedback.text, primaryFeedback.tone);
    } else {
      const clock = formatClock(state.tick);
      const text = `Season advanced · ${clock.long}`;
      chronicle.unshift({ tick: state.tick, kind: 'advance', text });
      if (chronicle.length > 60) chronicle.length = 60;
      setFeedback(text, 'info');
    }

    if (nextCallouts.length > 0) setCallouts(nextCallouts);

    inlineError = '';
    renderHud();
    if (activeOverlay === 'context') renderContextSheet(false);
    if (activeOverlay === 'secondary') renderSecondaryPanel();
    requestRender();
  }

  function dispatchCommand(command) {
    const outcome = port.dispatch(command);
    if (!outcome.ok) {
      inlineError = outcome.message;
      setFeedback(outcome.message, 'error');
      if (activeOverlay === 'context') renderContextSheet(false);
      return outcome;
    }
    return outcome;
  }

  // Subscribe to injected GamePort
  const unsubscribe = port.subscribe((nextState, events) => {
    if (destroyed) return;
    handleStateUpdate(nextState, events);
  });

  // Button handlers
  advanceBtn.addEventListener('click', () => {
    dispatchCommand({ kind: 'advance' });
  });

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
    setOverlay(activeOverlay === 'secondary' ? 'none' : 'secondary');
    if (activeOverlay === 'secondary') secondaryCloseBtn.focus();
  });

  secondaryCloseBtn.addEventListener('click', () => {
    setOverlay('none');
    mapStage.focus();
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
  let lastPinch = null;

  function getCanvasLocalPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function pinchMetrics() {
    const pts = Array.from(activePointers.values());
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      midX: (pts[0].x + pts[1].x) / 2,
      midY: (pts[0].y + pts[1].y) / 2,
    };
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
      lastPinch = null;
    } else if (activePointers.size === 2) {
      didDrag = true;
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
        const factor = next.dist / lastPinch.dist;
        camera = zoomCameraAt(
          camera,
          factor,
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
      const totalDist = Math.hypot(pt.x - dragStart.x, pt.y - dragStart.y);
      if (!didDrag && totalDist >= 8) {
        didDrag = true;
        canvas.classList.add('is-panning');
      }
      if (didDrag) {
        const dx = pt.x - dragStart.lastX;
        const dy = pt.y - dragStart.lastY;
        camera = panCameraBy(
          camera,
          dx,
          dy,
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

    const shouldTap = wasTracked && e.type === 'pointerup' && !didDrag;
    dragStart = null;
    didDrag = false;

    if (shouldTap) {
      const hit = screenToTile(
        pt.x,
        pt.y,
        camera,
        viewport.width,
        viewport.height,
        state.config.width,
        state.config.height
      );
      if (hit) {
        selectTile(hit.id, { openSheet: true, focusControl: false });
      } else if (activeOverlay !== 'none') {
        setOverlay('none');
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const pt = getCanvasLocalPoint(e);
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    camera = zoomCameraAt(
      camera,
      factor,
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

  // Keyboard navigation & shortcuts
  function onKeyDown(e) {
    const targetTag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const inTextField = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

    if (e.key === 'Escape') {
      if (activeOverlay !== 'none') {
        e.preventDefault();
        setOverlay('none');
        mapStage.focus();
      }
      return;
    }

    if (inTextField) return;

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
        const firstLand = findFirstBuildableTile(state);
        curX = firstLand ? firstLand.x : 0;
        curY = firstLand ? firstLand.y : 0;
      } else {
        const cur = state.tiles[selectedTileId];
        curX = Math.max(0, Math.min(gw - 1, cur.x + dx));
        curY = Math.max(0, Math.min(gh - 1, cur.y + dy));
      }
      selectTile(curY * gw + curX, { openSheet: activeOverlay === 'context', focusControl: false });
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && e.target === mapStage) {
      e.preventDefault();
      keyboardActive = true;
      if (selectedTileId === null) {
        const firstLand = findFirstBuildableTile(state);
        if (firstLand) selectTile(firstLand.id, { openSheet: true, focusControl: true });
      } else {
        setOverlay('context', true);
      }
    }
  }

  shell.addEventListener('keydown', onKeyDown);

  // Resize handling
  let resizeObserver = null;
  function onResize() {
    syncCanvasSize();
    requestRender();
  }

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mapStage);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
  }

  // Initial render
  renderHud();
  syncCanvasSize();
  paintNow();

  return {
    destroy() {
      destroyed = true;
      unsubscribe();
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      if (feedbackTimer) clearTimeout(feedbackTimer);
      if (calloutTimer) clearTimeout(calloutTimer);
      if (resizeObserver) resizeObserver.disconnect();
      if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('wheel', onWheel);
      shell.removeEventListener('keydown', onKeyDown);
      container.innerHTML = '';
    },
    getUiState() {
      return {
        mode,
        camera: { ...camera },
        viewport: { ...viewport },
        selectedTileId,
        activeOverlay,
        guideDismissed,
        reducedMotion: isReducedMotion(),
        renderCount,
        chronicleCount: chronicle.length,
        state,
      };
    },
    selectTile,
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
  };
}
