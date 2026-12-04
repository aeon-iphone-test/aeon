// AEON D11/D14/D16 Compact Read-Only Local Market Evidence Component
// Pure injected view-model panel for optional Realms detail (no permanent navigation, no finance dashboard).
// Bounded 1–3 rows, quotes explicitly labelled indicative (never monetary charges), planned volume
// separated from actual delivered, current-season vs older retained receipt distinction via optional
// currentTurn, optional current participant relationship context (never delivery cause), one largest
// driver, honest receipt-only empty/no-shipment wording, plain-text DOM only.

export const MAX_MARKET_ROWS = 3;
export const MAX_PARTNER_LABEL_LEN = 48;

export const MARKET_RELATIONSHIP_STANCES = Object.freeze([
  'active',
  'expired',
  'untruced',
]);

const VALID_RELATIONSHIP_STANCE_SET = new Set(MARKET_RELATIONSHIP_STANCES);

export const MARKET_GOOD_LABELS = Object.freeze({
  food: 'Food',
  wood: 'Wood',
  timber: 'Wood',
  ore: 'Ore',
  tools: 'Tools',
});

export const MARKET_REASON_LABELS = Object.freeze({
  'no-lane': 'No open trade lane available between realms.',
  truce: 'No active truce permits cross-border transfer.',
  reserve: 'Origin stock is at its protected domestic reserve.',
  friction: 'Route terrain friction outweighs the indicative quote gap.',
  full: 'Destination storage is full.',
  capacity: 'Route haul capacity is full.',
  'no-deficit': 'Destination already meets its local need.',
});

function isFiniteInt(n) {
  return typeof n === 'number' && Number.isInteger(n);
}

function isNonNegInt(n) {
  return isFiniteInt(n) && n >= 0;
}

/**
 * Normalize an optional non-negative integer `currentTurn` from either a number or an options/model object.
 *
 * @param {unknown} input
 * @returns {number | null}
 */
export function normalizeCurrentTurn(input) {
  if (isNonNegInt(input)) return input;
  if (input && typeof input === 'object' && isNonNegInt(input.currentTurn)) {
    return input.currentTurn;
  }
  return null;
}

/**
 * Pure recency classifier comparing an observed receipt's `rowTurn` against an optional `currentTurn`.
 * Never guesses why no delivery happened on `currentTurn`; strictly reports what the receipt shows.
 *
 * @param {number} rowTurn
 * @param {number | null} currentTurn
 * @returns {{ kind: 'unspecified' | 'current' | 'retained', badgeText: string, noteText: string }}
 */
export function classifyMarketRecency(rowTurn, currentTurn) {
  if (!isNonNegInt(rowTurn) || !isNonNegInt(currentTurn)) {
    return Object.freeze({ kind: 'unspecified', badgeText: '', noteText: '' });
  }
  if (rowTurn === currentTurn) {
    return Object.freeze({
      kind: 'current',
      badgeText: 'This season',
      noteText: '',
    });
  }
  if (rowTurn < currentTurn) {
    return Object.freeze({
      kind: 'retained',
      badgeText: `Earlier: Turn ${rowTurn}`,
      noteText: `No delivery recorded this season (Turn ${currentTurn}). Showing older retained Turn ${rowTurn} receipt.`,
    });
  }
  return Object.freeze({ kind: 'unspecified', badgeText: '', noteText: '' });
}

/**
 * Honest empty-state message keyed solely to the absence of a recorded receipt.
 * Never guesses blocked reasons.
 *
 * @param {number | null} currentTurn
 * @returns {string}
 */
export function formatEmptyMarketMessage(currentTurn) {
  const turn = normalizeCurrentTurn(currentTurn);
  if (turn !== null) {
    return `No regional market shipment recorded this season (Turn ${turn}).`;
  }
  return 'No regional market shipment recorded yet.';
}

/**
 * Pure normalizer for an optional current participant relationship context on a receipt.
 * Omits rival-only or missing/invalid entries, bounds partner label length, strips any extra
 * properties (no map/coordinate leaks), and never invents a turn when omitted.
 *
 * @param {unknown} raw
 * @returns {{ partner: string, stance: 'active' | 'expired' | 'untruced', turn: number | null } | null}
 */
export function normalizeMarketRelationship(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.rivalOnly === true || raw.playerInvolved === false) return null;

  const rawPartner = typeof raw.partner === 'string' ? raw.partner.trim() : '';
  if (!rawPartner) return null;
  const partner =
    rawPartner.length > MAX_PARTNER_LABEL_LEN
      ? `${rawPartner.slice(0, MAX_PARTNER_LABEL_LEN - 3).trimEnd()}...`
      : rawPartner;

  const stance = typeof raw.stance === 'string' ? raw.stance.trim().toLowerCase() : '';
  if (!VALID_RELATIONSHIP_STANCE_SET.has(stance)) return null;

  const turn = raw.turn !== undefined && raw.turn !== null && isNonNegInt(raw.turn) ? raw.turn : null;

  return Object.freeze({ partner, stance, turn });
}

/**
 * Pure plain-text formatter presenting participant stance strictly as current diplomatic context,
 * never as a causal explanation for delivery or non-delivery, and never inventing dates/turns.
 *
 * @param {ReturnType<typeof normalizeMarketRelationship>} rel
 * @returns {string}
 */
export function formatMarketRelationship(rel) {
  if (!rel) return '';
  const suffix = rel.turn !== null ? ` (Turn ${rel.turn})` : '';
  if (rel.stance === 'active') {
    const activeSuffix = rel.turn !== null ? ` (until Turn ${rel.turn})` : '';
    return `Current context: Truce with ${rel.partner} active${activeSuffix}.`;
  }
  if (rel.stance === 'expired') {
    return `Current context: Truce with ${rel.partner} expired${suffix}.`;
  }
  return `Current context: No active truce with ${rel.partner}${suffix}.`;
}

function formatGoodLabel(good) {
  const key = typeof good === 'string' ? good.trim().toLowerCase() : '';
  if (!key) return 'Good';
  if (MARKET_GOOD_LABELS[key]) return MARKET_GOOD_LABELS[key];
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function formatReasonText(reason) {
  if (!reason) return '';
  const lower = reason.toLowerCase();
  if (MARKET_REASON_LABELS[lower]) return MARKET_REASON_LABELS[lower];
  return reason;
}

/**
 * Pure normalizer for an injected local-market DTO row.
 * Rejects malformed entries; preserves optional `delivered` distinctly from planned `units`,
 * optional per-row `currentTurn`, and optional current participant `relationship` (omitted when
 * `rivalOnly === true` or missing/invalid).
 *
 * @param {unknown} raw
 * @returns {{
 *   id: string,
 *   good: string,
 *   from: string,
 *   to: string,
 *   sourceQuote: number,
 *   destinationQuote: number,
 *   friction: number,
 *   net: number,
 *   units: number,
 *   turn: number,
 *   delivered: number | null,
 *   reason: string,
 *   currentTurn?: number,
 *   relationship?: { partner: string, stance: 'active' | 'expired' | 'untruced', turn: number | null }
 * } | null}
 */
export function normalizeLocalMarketRow(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const good = typeof raw.good === 'string' ? raw.good.trim().toLowerCase() : '';
  const from = typeof raw.from === 'string' ? raw.from.trim() : '';
  const to = typeof raw.to === 'string' ? raw.to.trim() : '';
  if (!id || !good || !from || !to) return null;

  if (
    !isNonNegInt(raw.sourceQuote) ||
    !isNonNegInt(raw.destinationQuote) ||
    !isNonNegInt(raw.friction) ||
    !isFiniteInt(raw.net) ||
    !isNonNegInt(raw.units) ||
    !isNonNegInt(raw.turn)
  ) {
    return null;
  }

  const delivered =
    raw.delivered !== undefined && raw.delivered !== null && isNonNegInt(raw.delivered)
      ? raw.delivered
      : null;

  const reason = typeof raw.reason === 'string' ? raw.reason.trim() : '';
  const rowCurrentTurn = normalizeCurrentTurn(raw.currentTurn);
  const relationship = raw.rivalOnly === true ? null : normalizeMarketRelationship(raw.relationship);

  const normalized = {
    id,
    good,
    from,
    to,
    sourceQuote: raw.sourceQuote,
    destinationQuote: raw.destinationQuote,
    friction: raw.friction,
    net: raw.net,
    units: raw.units,
    turn: raw.turn,
    delivered,
    reason,
  };
  if (rowCurrentTurn !== null) {
    normalized.currentTurn = rowCurrentTurn;
  }
  if (relationship !== null) {
    normalized.relationship = relationship;
  }

  return Object.freeze(normalized);
}

/**
 * Pure bounded slice helper: normalizes and caps displayed rows to at most `MAX_MARKET_ROWS` (3).
 *
 * @param {readonly unknown[] | null | undefined} rows
 */
export function boundLocalMarketRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return Object.freeze({ items: Object.freeze([]), totalValid: 0, truncated: false });
  }
  const valid = [];
  for (const r of rows) {
    const norm = normalizeLocalMarketRow(r);
    if (norm) valid.push(norm);
  }
  const items = valid.slice(0, MAX_MARKET_ROWS);
  return Object.freeze({
    items: Object.freeze(items),
    totalValid: valid.length,
    truncated: valid.length > MAX_MARKET_ROWS,
  });
}

/**
 * Identifies ONE largest driver for an indicative local-market candidate lane.
 * Uses only observed quote spread and route friction — never invents monetary charges or forecasts.
 *
 * @param {NonNullable<ReturnType<typeof normalizeLocalMarketRow>>} row
 */
export function identifyLargestDriver(row) {
  const spread = row.destinationQuote - row.sourceQuote;
  const spreadStr = spread >= 0 ? `+${spread}` : String(spread);

  if (row.friction > 0 && (row.net <= 0 || row.friction >= Math.abs(spread))) {
    return Object.freeze({
      kind: 'friction',
      label: 'Route friction',
      text: `Largest driver: Route friction (${row.friction}) vs quote spread (${spreadStr}).`,
    });
  }

  if (spread > 0) {
    const destPull = Math.max(0, row.destinationQuote - 100);
    const originPush = Math.max(0, 100 - row.sourceQuote);
    if (destPull >= originPush) {
      return Object.freeze({
        kind: 'destination-need',
        label: 'Destination need',
        text: `Largest driver: Destination need (indicative ${row.destinationQuote} vs source ${row.sourceQuote}).`,
      });
    }
    return Object.freeze({
      kind: 'origin-surplus',
      label: 'Origin surplus',
      text: `Largest driver: Origin surplus (source ${row.sourceQuote} vs destination ${row.destinationQuote}).`,
    });
  }

  return Object.freeze({
    kind: 'flat-spread',
    label: 'No quote gap',
    text: `Largest driver: No positive quote gap (source ${row.sourceQuote} vs destination ${row.destinationQuote}).`,
  });
}

/**
 * Pure plain-text formatter separating indicative quotes, planned volume, actual delivered volume,
 * optional current-season vs older retained receipt status, one largest driver, and any observed
 * reason (never guessing a blocked reason when omitted). No invented glyph dependence.
 *
 * @param {NonNullable<ReturnType<typeof normalizeLocalMarketRow>>} row
 * @param {number | { currentTurn?: number | null } | null} [options]
 */
export function formatLocalMarketRow(row, options = null) {
  const goodLabel = formatGoodLabel(row.good);
  const netStr = row.net >= 0 ? `+${row.net}` : String(row.net);
  const driver = identifyLargestDriver(row);
  const isPosted = row.delivered !== null;
  const hasActual = isPosted && row.delivered > 0;
  const statusKind = hasActual ? 'delivered' : row.units === 0 || row.reason ? 'blocked' : 'indicative';
  const statusLabel = hasActual
    ? `Delivered ${row.delivered}`
    : isPosted
      ? 'Delivered 0'
      : 'Indicative only';

  const optTurn = normalizeCurrentTurn(options);
  const effectiveCurrentTurn = optTurn !== null ? optTurn : normalizeCurrentTurn(row.currentTurn);
  const recency = classifyMarketRecency(row.turn, effectiveCurrentTurn);

  const quotesLine = `Indicative quotes (not charges): Source ${row.sourceQuote}, Dest ${row.destinationQuote}, Friction ${row.friction}, Net ${netStr}.`;
  const volumeLine = isPosted
    ? `Planned volume: ${row.units} | Actual delivered: ${row.delivered}`
    : `Planned volume: ${row.units} | Actual delivered: Not posted yet`;

  // Keyed strictly to an observed reason on the receipt; never guess a blocked reason when omitted.
  const reasonText = row.reason ? `Reason: ${formatReasonText(row.reason)}` : '';
  const relationship = normalizeMarketRelationship(row.relationship);
  const relationshipText = formatMarketRelationship(relationship);

  const routeLine = `${row.from} to ${row.to}`;
  const srSummary = [
    `${routeLine}, ${goodLabel}, Turn ${row.turn}.`,
    `${statusLabel}.`,
    recency.badgeText ? `${recency.badgeText}.` : '',
    recency.noteText,
    quotesLine,
    volumeLine + '.',
    driver.text,
    relationshipText,
    reasonText,
  ]
    .filter(Boolean)
    .join(' ');

  return Object.freeze({
    goodLabel,
    netStr,
    driver,
    statusKind,
    statusLabel,
    recency,
    relationship,
    relationshipText,
    routeLine,
    quotesLine,
    volumeLine,
    reasonText,
    srSummary,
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

/**
 * Mount the compact read-only AEON Local Market Evidence panel onto `root`.
 * Accepts bounded 1–3 DTO rows via `render(rows, options?)` (or `render({ rows, currentTurn })`)
 * and cleans up via `destroy()`. Backwards-compatible when `currentTurn` is omitted.
 *
 * @param {HTMLElement} root
 * @param {{ currentTurn?: number | null }} [mountOptions]
 * @returns {{
 *   render: (
 *     rowsOrPayload: readonly unknown[] | { rows?: readonly unknown[], currentTurn?: number | null } | null | undefined,
 *     options?: number | { currentTurn?: number | null } | null
 *   ) => void,
 *   destroy: () => void
 * }}
 */
export function mountLocalMarketEvidence(root, mountOptions = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountLocalMarketEvidence requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountLocalMarketEvidence requires a valid Document.');
  }

  const defaultCurrentTurn = normalizeCurrentTurn(mountOptions);

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-lme-panel',
    role: 'region',
    'aria-label': 'Local market indicative quotes and trade lanes',
    'data-testid': 'local-market-panel',
    'data-state': 'empty',
  });
  const liveEl = makeEl(doc, 'span', {
    class: 'aeon-lme-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'lme-live-status',
  });
  const bodyEl = makeEl(doc, 'div', {
    class: 'aeon-lme-body',
    'data-testid': 'local-market-body',
  });

  panelEl.appendChild(liveEl);
  panelEl.appendChild(bodyEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let bounded = boundLocalMarketRows([]);
  let activeCurrentTurn = defaultCurrentTurn;
  let activeId = null;
  let tabCleanup = [];

  function clearTabListeners() {
    for (const off of tabCleanup) off();
    tabCleanup = [];
  }

  function renderActiveView(focusActiveTab) {
    if (destroyed) return;
    clearTabListeners();
    bodyEl.replaceChildren();

    const rows = bounded.items;
    if (rows.length === 0) {
      const emptyMsg = formatEmptyMarketMessage(activeCurrentTurn);
      panelEl.setAttribute('data-state', 'empty');
      panelEl.setAttribute('data-recency', 'empty');
      bodyEl.appendChild(
        makeEl(doc, 'p', { class: 'aeon-lme-empty', 'data-testid': 'lme-empty' }, emptyMsg)
      );
      liveEl.textContent = emptyMsg;
      return;
    }

    panelEl.setAttribute('data-state', 'populated');

    if (!rows.some((r) => r.id === activeId)) {
      activeId = rows[0].id;
    }
    const activeIdx = Math.max(0, rows.findIndex((r) => r.id === activeId));
    const activeRow = rows[activeIdx] || rows[0];
    const fmt = formatLocalMarketRow(activeRow, activeCurrentTurn);
    panelEl.setAttribute('data-recency', fmt.recency.kind);
    const hasTabs = rows.length > 1;
    let activeTabBtn = null;

    if (hasTabs) {
      const tabList = makeEl(doc, 'div', {
        class: 'aeon-lme-tabs',
        role: 'tablist',
        'aria-label': 'Observed local market lanes (up to 3)',
        'data-testid': 'lme-tablist',
      });

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rFmt = formatLocalMarketRow(row, activeCurrentTurn);
        const selected = row.id === activeRow.id;
        const btn = makeEl(doc, 'button', {
          type: 'button',
          role: 'tab',
          id: `aeon-lme-tab-${i}`,
          class: 'aeon-lme-tab',
          'data-testid': `lme-tab-${i}`,
          'data-lane-id': row.id,
          'data-status': rFmt.statusKind,
          'data-recency': rFmt.recency.kind,
          'aria-selected': selected ? 'true' : 'false',
          'aria-controls': 'aeon-lme-tabpanel',
          tabindex: selected ? '0' : '-1',
        });

        btn.appendChild(
          makeEl(doc, 'span', { class: 'aeon-lme-tab-name' }, `${rFmt.goodLabel} T${row.turn}`)
        );
        btn.appendChild(
          makeEl(
            doc,
            'span',
            { class: 'aeon-lme-tab-net' },
            rFmt.recency.kind === 'retained' ? `Earlier ${rFmt.netStr}` : `Net ${rFmt.netStr}`
          )
        );

        const onClick = () => {
          if (destroyed) return;
          activeId = row.id;
          renderActiveView(true);
        };
        const onKeyDown = (e) => {
          if (destroyed) return;
          let nextIdx = -1;
          if (e.key === 'ArrowRight') nextIdx = (i + 1) % rows.length;
          else if (e.key === 'ArrowLeft') nextIdx = (i - 1 + rows.length) % rows.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = rows.length - 1;
          if (nextIdx !== -1) {
            e.preventDefault();
            activeId = rows[nextIdx].id;
            renderActiveView(true);
          }
        };

        btn.addEventListener('click', onClick);
        btn.addEventListener('keydown', onKeyDown);
        tabCleanup.push(() => {
          btn.removeEventListener('click', onClick);
          btn.removeEventListener('keydown', onKeyDown);
        });

        if (selected) activeTabBtn = btn;
        tabList.appendChild(btn);
      }

      bodyEl.appendChild(tabList);
    }

    const cardAttrs = {
      id: 'aeon-lme-tabpanel',
      class: 'aeon-lme-card',
      'data-testid': 'lme-card',
      'data-lane-id': activeRow.id,
      'data-status': fmt.statusKind,
      'data-recency': fmt.recency.kind,
      ...(hasTabs ? { role: 'tabpanel', 'aria-labelledby': `aeon-lme-tab-${activeIdx}` } : {}),
    };
    const card = makeEl(doc, 'div', cardAttrs);

    // 1. Header: route endpoints + good + turn + clear plain-text status (+ optional recency pill)
    const head = makeEl(doc, 'div', { class: 'aeon-lme-head', 'data-testid': 'lme-header' });
    head.appendChild(
      makeEl(doc, 'span', { class: 'aeon-lme-route', 'data-testid': 'lme-route' }, fmt.routeLine)
    );
    const meta = makeEl(doc, 'span', { class: 'aeon-lme-meta' });
    meta.appendChild(
      makeEl(doc, 'span', { class: 'aeon-lme-pill', 'data-testid': 'lme-good' }, `${fmt.goodLabel}, Turn ${activeRow.turn}`)
    );
    meta.appendChild(
      makeEl(
        doc,
        'span',
        { class: 'aeon-lme-pill', 'data-status': fmt.statusKind, 'data-testid': 'lme-status' },
        fmt.statusLabel
      )
    );
    if (fmt.recency.badgeText) {
      meta.appendChild(
        makeEl(
          doc,
          'span',
          {
            class: 'aeon-lme-pill',
            'data-recency': fmt.recency.kind,
            'data-testid': 'lme-recency',
          },
          fmt.recency.badgeText
        )
      );
    }
    head.appendChild(meta);
    card.appendChild(head);

    // 1b. Honest retained-receipt season notice when receipt is older than currentTurn
    if (fmt.recency.noteText) {
      card.appendChild(
        makeEl(
          doc,
          'p',
          { class: 'aeon-lme-season-note', 'data-testid': 'lme-season-note' },
          fmt.recency.noteText
        )
      );
    }

    // 2. Indicative quotes line (never monetary charges)
    card.appendChild(
      makeEl(doc, 'p', { class: 'aeon-lme-line', 'data-testid': 'lme-quotes' }, fmt.quotesLine)
    );

    // 3. Planned volume vs Actual delivered (strictly separated)
    card.appendChild(
      makeEl(
        doc,
        'p',
        { class: 'aeon-lme-volume', 'data-testid': 'lme-volume' },
        fmt.volumeLine
      )
    );

    // 4. Single largest driver
    card.appendChild(
      makeEl(
        doc,
        'p',
        {
          class: 'aeon-lme-driver',
          'data-driver': fmt.driver.kind,
          'data-testid': 'lme-driver',
        },
        fmt.driver.text
      )
    );

    // 4b. Optional current participant relationship context (never delivery cause; omitted for rival-only or missing data)
    if (fmt.relationship && fmt.relationshipText) {
      card.appendChild(
        makeEl(
          doc,
          'p',
          {
            class: 'aeon-lme-relationship',
            'data-stance': fmt.relationship.stance,
            'data-testid': 'lme-relationship',
          },
          fmt.relationshipText
        )
      );
    }

    // 5. Observed constraint reason (only when actually supplied on receipt)
    if (fmt.reasonText) {
      card.appendChild(
        makeEl(doc, 'p', { class: 'aeon-lme-reason', 'data-testid': 'lme-reason' }, fmt.reasonText)
      );
    }

    // 6. Bound indicator only when caller supplied > 3 rows
    if (bounded.truncated) {
      card.appendChild(
        makeEl(
          doc,
          'p',
          { class: 'aeon-lme-bound', 'data-testid': 'lme-bound-note' },
          `Showing ${MAX_MARKET_ROWS} of ${bounded.totalValid} observed lanes.`
        )
      );
    }

    bodyEl.appendChild(card);
    liveEl.textContent = fmt.srSummary;

    if (focusActiveTab && activeTabBtn && typeof activeTabBtn.focus === 'function') {
      activeTabBtn.focus();
    }
  }

  function render(rowsOrPayload, options) {
    if (destroyed) return;
    const prevFocusedTab =
      doc.activeElement &&
      panelEl.contains(doc.activeElement) &&
      doc.activeElement.getAttribute('role') === 'tab';

    const isPayloadObj =
      rowsOrPayload &&
      typeof rowsOrPayload === 'object' &&
      !Array.isArray(rowsOrPayload);
    const rawRows = isPayloadObj ? rowsOrPayload.rows : rowsOrPayload;
    const optTurn = normalizeCurrentTurn(options);
    const payloadTurn = isPayloadObj ? normalizeCurrentTurn(rowsOrPayload.currentTurn) : null;
    activeCurrentTurn =
      optTurn !== null ? optTurn : payloadTurn !== null ? payloadTurn : defaultCurrentTurn;

    bounded = boundLocalMarketRows(rawRows);
    renderActiveView(Boolean(prevFocusedTab));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTabListeners();
    bounded = boundLocalMarketRows([]);
    activeCurrentTurn = defaultCurrentTurn;
    activeId = null;
    bodyEl.replaceChildren();
    liveEl.textContent = '';
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
  }

  // Initial honest empty render
  render([], defaultCurrentTurn);

  return { render, destroy };
}
