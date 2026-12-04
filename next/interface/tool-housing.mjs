// AEON D18 Isolated Tool-Built Housing Action Component
// Pure isolated control for the optional adaptive-market town Work panel (no permanent navigation,
// no engine or app-entry imports, no guessed stock, no autonomous spend, plain-text DOM only).
// Exact trial rule: spend 2 local tools + 2 local timber for +4 beds (max 20); normal 3-timber +2 bed action remains separate.

export const TOOL_HOUSING_TOOLS_COST = 2;
export const TOOL_HOUSING_TIMBER_COST = 2;
export const TOOL_HOUSING_BEDS_GAIN = 4;
export const TOOL_HOUSING_MAX_BEDS = 20;

export const TOOL_HOUSING_COST_LABEL =
  'Cost: 2 local tools + 2 local timber for +4 beds (max 20).';

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

/**
 * Pure fail-closed normalizer for the Tool-Built Housing DTO.
 * Requires explicit non-negative integer `housing`, `timber`, and `tools` (never guesses stock)
 * and boolean `available`. Returns `null` when absent or malformed so the component hides cleanly.
 *
 * @param {unknown} raw
 * @returns {{
 *   housing: number,
 *   timber: number,
 *   tools: number,
 *   available: boolean,
 *   reason: string
 * } | null}
 */
export function normalizeToolHousingModel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!isNonNegInt(raw.housing) || !isNonNegInt(raw.timber) || !isNonNegInt(raw.tools)) {
    return null;
  }
  if (typeof raw.available !== 'boolean') {
    return null;
  }
  const reason = typeof raw.reason === 'string' ? raw.reason.trim() : '';

  return Object.freeze({
    housing: raw.housing,
    timber: raw.timber,
    tools: raw.tools,
    available: raw.available,
    reason,
  });
}

/**
 * Pure view-model formatter deriving enabled state, exact gain within the 20-bed cap,
 * visible stock/cost copy, disabled reason, and accessible aria-label solely from the DTO.
 * Never guesses stock or reasons.
 *
 * @param {NonNullable<ReturnType<typeof normalizeToolHousingModel>>} model
 */
export function formatToolHousingView(model) {
  const atCap = model.housing >= TOOL_HOUSING_MAX_BEDS;
  const hasTools = model.tools >= TOOL_HOUSING_TOOLS_COST;
  const hasTimber = model.timber >= TOOL_HOUSING_TIMBER_COST;
  const enabled = model.available && !atCap && hasTools && hasTimber;
  const bedsGain = Math.max(0, Math.min(TOOL_HOUSING_BEDS_GAIN, TOOL_HOUSING_MAX_BEDS - model.housing));
  const targetBeds = Math.min(TOOL_HOUSING_MAX_BEDS, model.housing + bedsGain);

  let disabledReason = '';
  if (!enabled) {
    if (model.reason) {
      disabledReason = model.reason;
    } else if (atCap) {
      disabledReason = `Housing is at max capacity (${model.housing}/${TOOL_HOUSING_MAX_BEDS} beds).`;
    } else if (!hasTools && !hasTimber) {
      disabledReason = `Need ${TOOL_HOUSING_TOOLS_COST} local tools and ${TOOL_HOUSING_TIMBER_COST} local timber (have ${model.tools} tools, ${model.timber} timber).`;
    } else if (!hasTools) {
      disabledReason = `Need ${TOOL_HOUSING_TOOLS_COST} local tools (have ${model.tools}).`;
    } else if (!hasTimber) {
      disabledReason = `Need ${TOOL_HOUSING_TIMBER_COST} local timber (have ${model.timber}).`;
    } else {
      disabledReason = 'Tool-built housing is currently unavailable.';
    }
  }

  const buttonTitle =
    enabled && bedsGain < TOOL_HOUSING_BEDS_GAIN
      ? `Build housing with tools (+${bedsGain} beds to ${targetBeds}/${TOOL_HOUSING_MAX_BEDS} max)`
      : `Build housing with tools (+${TOOL_HOUSING_BEDS_GAIN} beds)`;

  const costText = TOOL_HOUSING_COST_LABEL;
  const stockText = `Local stock: ${model.tools} tools, ${model.timber} timber | Housing: ${model.housing}/${TOOL_HOUSING_MAX_BEDS} beds`;
  const statusNote = enabled ? model.reason : disabledReason;

  const ariaLabel = enabled
    ? `${buttonTitle}. Spend 2 local tools and 2 local timber. Current housing ${model.housing} of ${TOOL_HOUSING_MAX_BEDS} beds.`
    : `Build housing with tools unavailable. ${disabledReason}`;

  return Object.freeze({
    enabled,
    atCap,
    bedsGain,
    targetBeds,
    buttonTitle,
    costText,
    stockText,
    disabledReason,
    statusNote,
    ariaLabel,
  });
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

let nextMountId = 0;

/**
 * Mount the isolated AEON D18 Tool-Built Housing action onto `root`.
 * Strictly uses an injected click callback (`onBuild` or `onClick`); performs zero autonomous spend
 * and mutates nothing unless the host renders an updated DTO.
 *
 * @param {HTMLElement} root
 * @param {{ onBuild?: () => void, onClick?: () => void }} [options]
 * @returns {{ render: (model: unknown) => void, destroy: () => void }}
 */
export function mountToolHousing(root, options = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountToolHousing requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountToolHousing requires a valid Document.');
  }

  const onAction =
    options && typeof options.onBuild === 'function'
      ? options.onBuild
      : options && typeof options.onClick === 'function'
        ? options.onClick
        : null;

  const uid = ++nextMountId;
  const costId = `aeon-th-cost-${uid}`;
  const stockId = `aeon-th-stock-${uid}`;
  const reasonId = `aeon-th-reason-${uid}`;

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-th-panel',
    role: 'region',
    'aria-label': 'Tool-built housing action',
    'data-testid': 'tool-housing-panel',
    'data-state': 'hidden',
  });
  panelEl.hidden = true;

  const btnEl = makeEl(doc, 'button', {
    type: 'button',
    class: 'aeon-th-btn',
    'data-testid': 'th-build-btn',
    'aria-describedby': `${costId} ${stockId}`,
  });
  const btnTitleEl = makeEl(doc, 'span', {
    class: 'aeon-th-btn-title',
    'data-testid': 'th-btn-title',
  });
  const btnSubEl = makeEl(
    doc,
    'span',
    { class: 'aeon-th-btn-sub', 'data-testid': 'th-btn-cost' },
    '2 tools + 2 timber -> +4 beds (max 20)'
  );
  btnEl.appendChild(btnTitleEl);
  btnEl.appendChild(btnSubEl);

  const costEl = makeEl(
    doc,
    'p',
    { id: costId, class: 'aeon-th-cost', 'data-testid': 'th-cost' },
    TOOL_HOUSING_COST_LABEL
  );
  const stockEl = makeEl(doc, 'p', {
    id: stockId,
    class: 'aeon-th-stock',
    'data-testid': 'th-stock',
  });
  const reasonEl = makeEl(doc, 'p', {
    id: reasonId,
    class: 'aeon-th-reason',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'th-reason',
  });
  reasonEl.hidden = true;

  panelEl.appendChild(btnEl);
  panelEl.appendChild(costEl);
  panelEl.appendChild(stockEl);
  panelEl.appendChild(reasonEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let currentModel = null;
  let currentView = null;

  function handleClick() {
    if (destroyed || !currentModel || !currentView || !currentView.enabled) return;
    if (onAction) onAction();
  }

  btnEl.addEventListener('click', handleClick);

  function syncDom() {
    if (!currentModel) {
      currentView = null;
      panelEl.hidden = true;
      panelEl.setAttribute('data-state', 'hidden');
      panelEl.removeAttribute('data-enabled');
      btnEl.disabled = true;
      reasonEl.textContent = '';
      reasonEl.hidden = true;
      return;
    }

    const view = formatToolHousingView(currentModel);
    currentView = view;

    panelEl.hidden = false;
    panelEl.setAttribute('data-state', 'visible');
    panelEl.setAttribute('data-enabled', view.enabled ? 'true' : 'false');

    btnEl.disabled = !view.enabled;
    btnEl.setAttribute('aria-label', view.ariaLabel);
    btnTitleEl.textContent = view.buttonTitle;
    costEl.textContent = view.costText;
    stockEl.textContent = view.stockText;

    const describedBy = [costId, stockId];
    if (view.statusNote) {
      reasonEl.textContent = view.statusNote;
      reasonEl.hidden = false;
      describedBy.push(reasonId);
    } else {
      reasonEl.textContent = '';
      reasonEl.hidden = true;
    }
    btnEl.setAttribute('aria-describedby', describedBy.join(' '));
  }

  function render(rawModel) {
    if (destroyed) return;
    currentModel = normalizeToolHousingModel(rawModel);
    syncDom();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    currentModel = null;
    currentView = null;
    btnEl.removeEventListener('click', handleClick);
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
  }

  // Initial hidden state until host renders a valid DTO
  syncDom();

  return { render, destroy };
}
