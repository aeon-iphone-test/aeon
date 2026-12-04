// AEON D15 Compact Accessible Optional Trade Route Locator
// Pure isolated component for optional Realms detail (no global navigation, no engine or app-entry imports,
// no invented geography, no hidden rival coordinates). Enables jump-to-map buttons ONLY for actual posted
// Regional Markets shipment endpoints whose tile coordinates are explicitly known/visible (`known === true`).

export const TRADE_ROUTE_LOCATOR_HELP =
  'Jumps map view to a visible known shipment tile. Unknown or hidden tiles stay disabled.';

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

function normalizeCoords(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!isNonNegInt(raw.x) || !isNonNegInt(raw.y)) return null;
  return Object.freeze({ x: raw.x, y: raw.y });
}

/**
 * Pure fail-closed normalizer for one shipment endpoint (`origin` or `destination`).
 * Strips coordinates whenever `known !== true` so hidden rival geography can never leak into DOM or callbacks.
 *
 * @param {'origin' | 'destination'} role
 * @param {unknown} raw
 * @returns {{
 *   role: 'origin' | 'destination',
 *   label: string,
 *   known: boolean,
 *   tile: number | null,
 *   coords: { x: number, y: number } | null,
 *   locatable: boolean
 * } | null}
 */
export function normalizeTradeRouteEndpoint(role, raw) {
  if (role !== 'origin' && role !== 'destination') return null;
  if (!raw || typeof raw !== 'object') return null;
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  if (!label) return null;

  const known = raw.known === true;
  const tile = known && isNonNegInt(raw.tile) ? raw.tile : null;
  const coords = known ? normalizeCoords(raw.coords) : null;
  const locatable = known && (tile !== null || coords !== null);

  return Object.freeze({
    role,
    label,
    known,
    tile,
    coords,
    locatable,
  });
}

/**
 * Pure normalizer for the Trade Route Locator model.
 * Returns `null` (hiding the component) when no actual posted shipment is present.
 *
 * @param {unknown} raw
 * @returns {{
 *   receiptId: string,
 *   origin: NonNullable<ReturnType<typeof normalizeTradeRouteEndpoint>>,
 *   destination: NonNullable<ReturnType<typeof normalizeTradeRouteEndpoint>>,
 *   disabled: boolean,
 *   reason: string
 * } | null}
 */
export function normalizeTradeRouteLocatorModel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.posted === false) return null;

  const receiptId = typeof raw.receiptId === 'string' ? raw.receiptId.trim() : '';
  if (!receiptId) return null;

  if (raw.delivered !== undefined && raw.delivered !== null) {
    if (!isNonNegInt(raw.delivered) || raw.delivered === 0) return null;
  }

  const origin = normalizeTradeRouteEndpoint('origin', raw.origin);
  const destination = normalizeTradeRouteEndpoint('destination', raw.destination);
  if (!origin || !destination) return null;

  const disabled = Boolean(raw.disabled);
  const reason = typeof raw.reason === 'string' ? raw.reason.trim() : '';

  return Object.freeze({
    receiptId,
    origin,
    destination,
    disabled,
    reason,
  });
}

/**
 * Pure plain-text formatter for an endpoint locate button's visible text and accessible label.
 * Never reveals hidden coordinates and never invents tiles.
 *
 * @param {NonNullable<ReturnType<typeof normalizeTradeRouteEndpoint>>} endpoint
 * @param {boolean} panelDisabled
 */
export function formatEndpointActionLabel(endpoint, panelDisabled) {
  const roleWord = endpoint.role === 'origin' ? 'Origin' : 'Destination';
  const enabled = !panelDisabled && endpoint.locatable;
  const subText = endpoint.locatable
    ? endpoint.coords
      ? `Map (${endpoint.coords.x}, ${endpoint.coords.y})`
      : 'Locate on map'
    : 'Location unknown';

  const ariaLabel = enabled
    ? `Locate ${roleWord.toLowerCase()} ${endpoint.label} on map`
    : `${roleWord} ${endpoint.label} unavailable: map location unknown or disabled`;

  return Object.freeze({
    roleWord,
    enabled,
    subText,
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
 * Mount the compact accessible AEON Trade Route Locator onto `root`.
 * Injects `onLocate(target)` callback; performs no global navigation or map mutation directly.
 *
 * @param {HTMLElement} root
 * @param {{
 *   onLocate?: (target: {
 *     role: 'origin' | 'destination',
 *     receiptId: string,
 *     label: string,
 *     tile: number | null,
 *     coords: { x: number, y: number } | null
 *   }) => void
 * }} [options]
 * @returns {{ render: (model: unknown) => void, destroy: () => void }}
 */
export function mountTradeRouteLocator(root, options = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountTradeRouteLocator requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountTradeRouteLocator requires a valid Document.');
  }

  const onLocate = options && typeof options.onLocate === 'function' ? options.onLocate : null;
  const uid = ++nextMountId;
  const helpId = `aeon-trl-help-${uid}`;
  const reasonId = `aeon-trl-reason-${uid}`;

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-trl-panel',
    role: 'region',
    'aria-label': 'Locate posted shipment endpoints on map',
    'data-testid': 'trade-route-locator',
    'data-state': 'hidden',
  });
  panelEl.hidden = true;

  const actionsEl = makeEl(doc, 'div', {
    class: 'aeon-trl-actions',
    role: 'group',
    'aria-label': 'Shipment map jump controls',
    'data-testid': 'trl-actions',
  });

  function makeActionButton(role) {
    const btn = makeEl(doc, 'button', {
      type: 'button',
      class: 'aeon-trl-btn',
      'data-testid': `trl-locate-${role}`,
      'data-role': role,
      'aria-describedby': helpId,
    });
    const top = makeEl(doc, 'span', { class: 'aeon-trl-btn-role' });
    const name = makeEl(doc, 'span', { class: 'aeon-trl-btn-label' });
    const sub = makeEl(doc, 'span', { class: 'aeon-trl-btn-sub' });
    btn.appendChild(top);
    btn.appendChild(name);
    btn.appendChild(sub);
    return { btn, top, name, sub };
  }

  const originBtn = makeActionButton('origin');
  const destBtn = makeActionButton('destination');
  actionsEl.appendChild(originBtn.btn);
  actionsEl.appendChild(destBtn.btn);

  const helpEl = makeEl(
    doc,
    'p',
    { id: helpId, class: 'aeon-trl-help', 'data-testid': 'trl-help' },
    TRADE_ROUTE_LOCATOR_HELP
  );

  const reasonEl = makeEl(doc, 'p', {
    id: reasonId,
    class: 'aeon-trl-reason',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'trl-reason',
  });
  reasonEl.hidden = true;

  panelEl.appendChild(actionsEl);
  panelEl.appendChild(helpEl);
  panelEl.appendChild(reasonEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let currentModel = null;

  function emitLocate(endpoint) {
    if (destroyed || !currentModel || currentModel.disabled) return;
    if (!endpoint || !endpoint.locatable) return;
    if (!onLocate) return;
    onLocate(
      Object.freeze({
        role: endpoint.role,
        receiptId: currentModel.receiptId,
        label: endpoint.label,
        tile: endpoint.tile,
        coords: endpoint.coords,
      })
    );
  }

  const onOriginClick = () => emitLocate(currentModel ? currentModel.origin : null);
  const onDestClick = () => emitLocate(currentModel ? currentModel.destination : null);
  originBtn.btn.addEventListener('click', onOriginClick);
  destBtn.btn.addEventListener('click', onDestClick);

  function syncButton(parts, endpoint, describedBy) {
    const fmt = formatEndpointActionLabel(endpoint, currentModel.disabled);
    parts.top.textContent = fmt.roleWord;
    parts.name.textContent = endpoint.label;
    parts.sub.textContent = fmt.subText;
    parts.btn.disabled = !fmt.enabled;
    parts.btn.setAttribute('data-locatable', endpoint.locatable ? 'true' : 'false');
    parts.btn.setAttribute('aria-label', fmt.ariaLabel);
    parts.btn.setAttribute('aria-describedby', describedBy);
  }

  function syncDom() {
    if (!currentModel) {
      panelEl.hidden = true;
      panelEl.setAttribute('data-state', 'hidden');
      panelEl.removeAttribute('data-receipt-id');
      originBtn.btn.disabled = true;
      destBtn.btn.disabled = true;
      reasonEl.textContent = '';
      reasonEl.hidden = true;
      return;
    }

    panelEl.hidden = false;
    panelEl.setAttribute('data-state', 'visible');
    panelEl.setAttribute('data-receipt-id', currentModel.receiptId);

    const describedBy = currentModel.reason ? `${helpId} ${reasonId}` : helpId;
    syncButton(originBtn, currentModel.origin, describedBy);
    syncButton(destBtn, currentModel.destination, describedBy);

    if (currentModel.reason) {
      reasonEl.textContent = currentModel.reason;
      reasonEl.hidden = false;
    } else {
      reasonEl.textContent = '';
      reasonEl.hidden = true;
    }
  }

  function render(rawModel) {
    if (destroyed) return;
    currentModel = normalizeTradeRouteLocatorModel(rawModel);
    syncDom();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    currentModel = null;
    originBtn.btn.removeEventListener('click', onOriginClick);
    destBtn.btn.removeEventListener('click', onDestClick);
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
  }

  // Initial hidden state until an actual posted shipment is supplied
  syncDom();

  return { render, destroy };
}
