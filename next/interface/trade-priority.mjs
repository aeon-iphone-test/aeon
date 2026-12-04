// AEON D10/D13 Controlled Trade Priority Select
// Pure controlled component for optional Realms detail (no permanent navigation, no separate settings panel,
// no engine rules, no monetary or hypothetical claims). Preserves standard mode appearance verbatim and supports
// optional integrated Regional Markets mode clarifying player-lane-only scope vs rival market values.

export const TRADE_PRIORITIES = Object.freeze([
  'balanced',
  'food-security',
  'materials',
]);

export const TRADE_PRIORITY_SCOPES = Object.freeze([
  'standard',
  'regional-market',
]);

export const TRADE_PRIORITY_LABELS = Object.freeze({
  balanced: 'Balanced',
  'food-security': 'Food security',
  materials: 'Materials',
  'surplus-exports': 'Surplus exports',
  'hold-imports': 'No purchases',
  'retain-tools': 'Keep tools',
  'food-and-tools': 'Food first, keep tools',
});

export const TRADE_PRIORITY_HELP = 'Ranks eligible incoming shipments; no shipment guaranteed.';

export const TRADE_PRIORITY_REGIONAL_MARKET_HELP =
  'Applies only to player lanes; rival routes still use regional market values. Ranks eligible player lanes; no shipment guaranteed.';

export const TRADE_PRIORITY_REGIONAL_MARKET_SCOPE_LABEL = 'Regional markets: player lanes only';

const VALID_PRIORITY_SET = new Set(TRADE_PRIORITIES);
let nextMountId = 0;

/**
 * Resolve optional trade-priority scope (`'standard'` or `'regional-market'`).
 *
 * @param {unknown} raw
 * @param {'standard' | 'regional-market'} [fallback='standard']
 * @returns {'standard' | 'regional-market'}
 */
export function normalizeTradePriorityScope(raw, fallback = 'standard') {
  const base = fallback === 'regional-market' ? 'regional-market' : 'standard';
  if (!raw || typeof raw !== 'object') return base;
  if (raw.scope === 'regional-market' || raw.regionalMarket === true) return 'regional-market';
  if (raw.scope === 'standard' || raw.regionalMarket === false) return 'standard';
  return base;
}

/**
 * Pure normalizer for the controlled Trade Priority model.
 * Defaults unknown/missing priority cleanly to `'balanced'` and trims optional `reason`.
 * Preserves the exact `{ priority, disabled, reason }` shape in standard mode and adds
 * `scope: 'regional-market'` only when optional Regional Markets mode is requested.
 *
 * @param {unknown} raw
 * @returns {{
 *   priority: 'balanced' | 'food-security' | 'materials',
 *   disabled: boolean,
 *   reason: string,
 *   scope?: 'regional-market'
 * }}
 */
export function normalizeTradePriorityModel(raw,allowExports=false,allowHold=false) {
  if (!raw || typeof raw !== 'object') {
    return Object.freeze({ priority: 'balanced', disabled: false, reason: '' });
  }
  const priority = (VALID_PRIORITY_SET.has(raw.priority)||(allowExports&&raw.priority==='surplus-exports')||(allowHold&&(raw.priority==='hold-imports'||raw.priority==='retain-tools'||raw.priority==='food-and-tools'))) ? raw.priority : 'balanced';
  const disabled = Boolean(raw.disabled);
  const reason = typeof raw.reason === 'string' ? raw.reason.trim() : '';
  const scope = normalizeTradePriorityScope(raw, 'standard');
  if (scope === 'regional-market') {
    return Object.freeze({ priority, disabled, reason, scope: 'regional-market' });
  }
  return Object.freeze({ priority, disabled, reason });
}

function makeEl(doc, tag, attrs, text) {
  const el = doc.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      el.setAttribute(k, String(v));
    }
  }
  if (text !== undefined && text !== null && text !== '') {
    el.textContent = String(text);
  }
  return el;
}

/**
 * Mount the controlled AEON Trade Priority select onto `root`.
 * Returns `{ render(model), destroy() }`.
 *
 * Supports optional Regional Markets mode via either mount options
 * (`{ scope: 'regional-market' }` or `{ regionalMarket: true }`) or per-render model fields
 * (`model.scope === 'regional-market'` or `model.regionalMarket === true`).
 * Standard mode appearance and behavior remain unchanged when omitted.
 *
 * @param {HTMLElement} root
 * @param {{
 *   onChange?: (priority: 'balanced' | 'food-security' | 'materials') => void,
 *   scope?: 'standard' | 'regional-market',
 *   regionalMarket?: boolean
 * }} [options]
 * @returns {{ render: (model: unknown) => void, destroy: () => void }}
 */
export function mountTradePriority(root, options = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountTradePriority requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountTradePriority requires a valid Document.');
  }

  const onChange = options && typeof options.onChange === 'function' ? options.onChange : null;
  const allowExports=options.allowExports===true;
  const allowHold=options.allowHold===true;
  const displayed=allowExports?[...TRADE_PRIORITIES,'surplus-exports',...(allowHold?['hold-imports','retain-tools','food-and-tools']:[])]:TRADE_PRIORITIES;
  const defaultScope = normalizeTradePriorityScope(options, 'standard');
  const uid = ++nextMountId;
  const selectId = `aeon-tp-select-${uid}`;
  const scopeId = `aeon-tp-scope-${uid}`;
  const helpId = `aeon-tp-help-${uid}`;
  const reasonId = `aeon-tp-reason-${uid}`;

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-tp-panel',
    role: 'region',
    'aria-label': 'Incoming trade priority',
    'data-testid': 'trade-priority-panel',
    'data-scope': defaultScope,
  });

  const scopeEl = makeEl(
    doc,
    'p',
    {
      id: scopeId,
      class: 'aeon-tp-scope',
      'data-testid': 'tp-scope',
    },
    TRADE_PRIORITY_REGIONAL_MARKET_SCOPE_LABEL
  );
  scopeEl.hidden = defaultScope !== 'regional-market';

  const controlRow = makeEl(doc, 'div', { class: 'aeon-tp-row' });
  const labelEl = makeEl(
    doc,
    'label',
    { class: 'aeon-tp-label', for: selectId, 'data-testid': 'tp-label' },
    'Trade priority'
  );

  const selectWrap = makeEl(doc, 'div', { class: 'aeon-tp-select-wrap' });
  const selectEl = makeEl(doc, 'select', {
    id: selectId,
    class: 'aeon-tp-select',
    'data-testid': 'tp-select',
    'aria-describedby': helpId,
  });

  for (const id of displayed) {
    selectEl.appendChild(
      makeEl(doc, 'option', { value: id }, TRADE_PRIORITY_LABELS[id] || id)
    );
  }

  const chevEl = makeEl(doc, 'span', { class: 'aeon-tp-chev', 'aria-hidden': 'true' }, '▾');
  selectWrap.appendChild(selectEl);
  selectWrap.appendChild(chevEl);
  controlRow.appendChild(labelEl);
  controlRow.appendChild(selectWrap);

  const helpEl = makeEl(
    doc,
    'p',
    { id: helpId, class: 'aeon-tp-help', 'data-testid': 'tp-help' },
    defaultScope === 'regional-market' ? TRADE_PRIORITY_REGIONAL_MARKET_HELP : TRADE_PRIORITY_HELP
  );

  const reasonEl = makeEl(doc, 'p', {
    id: reasonId,
    class: 'aeon-tp-reason',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'tp-reason',
  });
  reasonEl.hidden = true;

  panelEl.appendChild(scopeEl);
  panelEl.appendChild(controlRow);
  panelEl.appendChild(helpEl);
  panelEl.appendChild(reasonEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let renderSeq = 0;
  let currentScope = defaultScope;
  let currentModel = normalizeTradePriorityModel(null);

  function syncDom() {
    const isRegionalMarket = currentScope === 'regional-market';
    selectEl.value = currentModel.priority;
    selectEl.disabled = currentModel.disabled;
    panelEl.setAttribute('data-priority', currentModel.priority);
    panelEl.setAttribute('data-disabled', currentModel.disabled ? 'true' : 'false');
    panelEl.setAttribute('data-scope', currentScope);
    panelEl.setAttribute(
      'aria-label',
      isRegionalMarket ? 'Player lane trade priority in Regional Markets' : 'Incoming trade priority'
    );

    scopeEl.hidden = !isRegionalMarket;
    helpEl.textContent = isRegionalMarket
      ? (allowExports?'Ranks eligible player imports or surplus sales. Independent rival trades and reserves still apply.':TRADE_PRIORITY_REGIONAL_MARKET_HELP)
      : TRADE_PRIORITY_HELP;

    if(allowHold&&currentModel.priority==='hold-imports')helpEl.textContent='No paid imports until you change this. Surplus sales and trade between rivals can continue.';
    if(allowHold&&currentModel.priority==='retain-tools')helpEl.textContent='No paid tool exports until you change this. Food trade, domestic freight and independent rival trades can continue.';
    if(allowHold&&currentModel.priority==='food-and-tools')helpEl.textContent='Prioritizes eligible food purchases for your towns and blocks paid tool exports. Other eligible trade can still happen.';

    const describedBy = [];
    if (isRegionalMarket) describedBy.push(scopeId);
    describedBy.push(helpId);

    if (currentModel.reason.length > 0) {
      reasonEl.textContent = currentModel.reason;
      reasonEl.hidden = false;
      describedBy.push(reasonId);
    } else {
      reasonEl.textContent = '';
      reasonEl.hidden = true;
    }
    selectEl.setAttribute('aria-describedby', describedBy.join(' '));
  }

  function handleChange() {
    if (destroyed) return;
    const next = selectEl.value;
    if (currentModel.disabled || !displayed.includes(next)) {
      selectEl.value = currentModel.priority;
      return;
    }
    const seqBefore = renderSeq;
    if (onChange) {
      onChange(next);
    }
    // Strictly controlled: keep displayed value aligned with last host-rendered committed model
    // unless onChange synchronously called render().
    if (!destroyed && renderSeq === seqBefore) {
      selectEl.value = currentModel.priority;
    }
  }

  selectEl.addEventListener('change', handleChange);

  function render(rawModel) {
    if (destroyed) return;
    renderSeq += 1;
    currentScope = normalizeTradePriorityScope(rawModel, defaultScope);
    currentModel = normalizeTradePriorityModel(rawModel,allowExports,allowHold);
    syncDom();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    selectEl.removeEventListener('change', handleChange);
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
  }

  // Initial controlled render
  syncDom();

  return { render, destroy };
}
