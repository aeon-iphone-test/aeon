// AEON D7 Compact Read-Only Trade Evidence Card
// Pure injected receipt view-model component for existing route/diplomacy sheets.
// Displays actual delivery vs pledged capacity, grounded refusal reason, and one next-action hint.
// Plain-text DOM insertion ONLY (textContent only), zero prices/forecasts, zero sliders, zero engine internals.

export const TRADE_GOODS = Object.freeze(['food', 'wood', 'ore', 'tools']);

export const TRADE_GOOD_LABELS = Object.freeze({
  food: 'Food',
  wood: 'Wood',
  ore: 'Ore',
  tools: 'Tools',
});

export const TRADE_REASONS = Object.freeze([
  'reserve',
  'full',
  'truce',
  'capacity',
  'no-deficit',
]);

export const TRADE_REASON_META = Object.freeze({
  reserve: Object.freeze({
    label: 'Origin reserve floor',
    detail: 'Origin held stock at its minimum safety reserve.',
    hint: 'Raise origin output or wait for surplus above reserve.',
  }),
  full: Object.freeze({
    label: 'Destination full',
    detail: 'Destination storage is already at capacity.',
    hint: 'Use or route stock out of the destination town.',
  }),
  truce: Object.freeze({
    label: 'No active truce',
    detail: 'Cross-border transfer requires an active truce.',
    hint: 'Offer or renew a truce in Realms diplomacy.',
  }),
  capacity: Object.freeze({
    label: 'Route capacity limit',
    detail: 'Transfer reached the route haul capacity limit.',
    hint: 'Prioritize Roads service or open an additional link.',
  }),
  'no-deficit': Object.freeze({
    label: 'No deficit',
    detail: 'Destination already meets its target stock level.',
    hint: 'No action needed unless another town needs supply.',
  }),
});

const VALID_GOOD_SET = new Set(TRADE_GOODS);
const VALID_REASON_SET = new Set(TRADE_REASONS);

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

/**
 * Pure read-only normalizer for an injected trade receipt row.
 * Rejects invalid goods, negative counts, or missing required endpoints.
 *
 * @param {unknown} raw
 * @returns {{
 *   id: string,
 *   from: string,
 *   to: string,
 *   good: 'food' | 'wood' | 'ore' | 'tools',
 *   turn: number,
 *   promised: number,
 *   delivered: number,
 *   reason: 'reserve' | 'full' | 'truce' | 'capacity' | 'no-deficit' | null
 * } | null}
 */
export function normalizeTradeReceipt(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const from = typeof raw.from === 'string' ? raw.from.trim() : '';
  const to = typeof raw.to === 'string' ? raw.to.trim() : '';
  if (!id || !from || !to) return null;
  if (!VALID_GOOD_SET.has(raw.good)) return null;
  if (!isNonNegInt(raw.turn) || !isNonNegInt(raw.promised) || !isNonNegInt(raw.delivered)) {
    return null;
  }

  const reason = VALID_REASON_SET.has(raw.reason) ? raw.reason : null;

  return Object.freeze({
    id,
    from,
    to,
    good: raw.good,
    turn: raw.turn,
    promised: raw.promised,
    delivered: raw.delivered,
    reason,
  });
}

/**
 * Pure epistemic formatter for a single normalized trade receipt.
 * Strictly distinguishes delivered transfers from unfulfilled proposals or grounded refusals.
 * Never displays a "delivered" claim for a proposal (delivered === 0), and never invents prices or forecasts.
 *
 * @param {ReturnType<typeof normalizeTradeReceipt>} row
 */
export function formatTradeEvidence(row) {
  const goodLabel = TRADE_GOOD_LABELS[row.good] || row.good;
  const ratioText = `${row.delivered}/${row.promised}`;
  const fillPct =
    row.promised > 0
      ? Math.max(0, Math.min(100, Math.round((row.delivered / row.promised) * 100)))
      : 0;
  const reasonMeta = row.reason ? TRADE_REASON_META[row.reason] : null;

  let outcome;
  let symbol;
  let statusText;
  let groundText;
  let hintText;

  if (row.delivered === 0 && !reasonMeta) {
    // Proposal / unshipped record: NEVER claim delivered!
    outcome = 'proposal';
    symbol = '◌';
    statusText = `Proposal · 0/${row.promised} shipped`;
    groundText = 'Proposal recorded — no units shipped yet.';
    hintText = 'Next: Advance a season to observe actual delivery.';
  } else if (row.delivered === 0 && reasonMeta) {
    // Grounded refusal / 0 delivery
    outcome = 'refused';
    symbol = '✕';
    statusText = `Not shipped · 0/${row.promised}`;
    groundText = `Blocked (${reasonMeta.label}): ${reasonMeta.detail}`;
    hintText = `Next: ${reasonMeta.hint}`;
  } else if (row.delivered > 0 && (row.delivered < row.promised || reasonMeta)) {
    // Partial actual delivery with observed constraint
    outcome = 'partial';
    symbol = '△';
    statusText = `Partial · ${ratioText} ${goodLabel.toLowerCase()}`;
    groundText = reasonMeta
      ? `${reasonMeta.label}: ${reasonMeta.detail}`
      : 'Partial delivery recorded below pledged capacity.';
    hintText = reasonMeta
      ? `Next: ${reasonMeta.hint}`
      : 'Next: Check origin surplus and route capacity on map.';
  } else {
    // Full actual delivery (delivered > 0 && delivered >= promised && !reason)
    outcome = 'delivered';
    symbol = '✓';
    statusText = `Delivered · ${ratioText} ${goodLabel.toLowerCase()}`;
    groundText = 'Actual transfer met pledged route capacity.';
    hintText = 'Next: Keep route and Roads service funded to sustain haul.';
  }

  const routeLine = `${row.from} → ${row.to}`;
  const srSummary = `${routeLine}, ${goodLabel}, Turn ${row.turn}. ${statusText}. ${groundText} ${hintText}`;

  return Object.freeze({
    goodLabel,
    ratioText,
    fillPct,
    outcome,
    symbol,
    statusText,
    groundText,
    hintText,
    routeLine,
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
 * Mount the compact read-only AEON D7 Trade Evidence card onto `root`.
 * Returns `{ render(rows), destroy() }`.
 *
 * @param {HTMLElement} root
 * @returns {{ render: (rows: readonly unknown[] | null | undefined) => void, destroy: () => void }}
 */
export function mountTradeEvidence(root) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountTradeEvidence requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountTradeEvidence requires a valid Document.');
  }

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-te-panel',
    role: 'region',
    'aria-label': 'Observed trade delivery receipts',
    'data-testid': 'trade-evidence-panel',
    'data-state': 'empty',
  });
  const liveEl = makeEl(doc, 'span', {
    class: 'aeon-te-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'te-live-status',
  });
  const bodyEl = makeEl(doc, 'div', {
    class: 'aeon-te-body',
    'data-testid': 'trade-evidence-body',
  });

  panelEl.appendChild(liveEl);
  panelEl.appendChild(bodyEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let currentRows = [];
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

    if (currentRows.length === 0) {
      panelEl.setAttribute('data-state', 'empty');
      bodyEl.appendChild(
        makeEl(
          doc,
          'p',
          { class: 'aeon-te-empty', 'data-testid': 'trade-evidence-empty' },
          'No trade receipts recorded yet.'
        )
      );
      liveEl.textContent = 'No trade receipts recorded yet.';
      return;
    }

    panelEl.setAttribute('data-state', 'populated');

    if (!currentRows.some((r) => r.id === activeId)) {
      activeId = currentRows[0].id;
    }
    const activeRow = currentRows.find((r) => r.id === activeId) || currentRows[0];
    const fmt = formatTradeEvidence(activeRow);
    const hasTabs = currentRows.length > 1;
    let activeTabBtn = null;

    if (hasTabs) {
      const tabList = makeEl(doc, 'div', {
        class: 'aeon-te-tabs',
        role: 'tablist',
        'aria-label': 'Recorded trade receipts',
        'data-testid': 'te-tablist',
      });

      for (let i = 0; i < currentRows.length; i++) {
        const row = currentRows[i];
        const rFmt = formatTradeEvidence(row);
        const selected = row.id === activeRow.id;
        const btn = makeEl(doc, 'button', {
          type: 'button',
          role: 'tab',
          id: `aeon-te-tab-${i}`,
          class: 'aeon-te-tab',
          'data-testid': `te-tab-${i}`,
          'data-receipt-id': row.id,
          'data-outcome': rFmt.outcome,
          'aria-selected': selected ? 'true' : 'false',
          'aria-controls': 'aeon-te-tabpanel',
          tabindex: selected ? '0' : '-1',
        });

        btn.appendChild(
          makeEl(doc, 'span', { class: 'aeon-te-tab-label' }, `${rFmt.symbol} ${rFmt.goodLabel} · T${row.turn}`)
        );
        btn.appendChild(
          makeEl(doc, 'span', { class: 'aeon-te-tab-ratio' }, rFmt.ratioText)
        );

        const onClick = () => {
          if (destroyed) return;
          activeId = row.id;
          renderActiveView(true);
        };
        const onKeyDown = (e) => {
          if (destroyed) return;
          let nextIdx = -1;
          if (e.key === 'ArrowRight') nextIdx = (i + 1) % currentRows.length;
          else if (e.key === 'ArrowLeft') nextIdx = (i - 1 + currentRows.length) % currentRows.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = currentRows.length - 1;
          if (nextIdx !== -1) {
            e.preventDefault();
            activeId = currentRows[nextIdx].id;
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

    const activeIdx = currentRows.findIndex((r) => r.id === activeRow.id);
    const cardAttrs = {
      id: 'aeon-te-tabpanel',
      class: 'aeon-te-card',
      'data-testid': 'te-card',
      'data-receipt-id': activeRow.id,
      'data-outcome': fmt.outcome,
      ...(hasTabs ? { role: 'tabpanel', 'aria-labelledby': `aeon-te-tab-${activeIdx}` } : {}),
    };
    const card = makeEl(doc, 'div', cardAttrs);

    // 1. Header: plain-text route endpoints + good badge + observed turn
    const head = makeEl(doc, 'div', { class: 'aeon-te-head', 'data-testid': 'te-header' });
    head.appendChild(
      makeEl(doc, 'span', { class: 'aeon-te-route', 'data-testid': 'te-route' }, fmt.routeLine)
    );
    const meta = makeEl(doc, 'span', { class: 'aeon-te-meta' });
    meta.appendChild(
      makeEl(
        doc,
        'span',
        { class: 'aeon-te-good', 'data-good': activeRow.good, 'data-testid': 'te-good' },
        fmt.goodLabel
      )
    );
    meta.appendChild(
      makeEl(doc, 'span', { class: 'aeon-te-turn', 'data-testid': 'te-turn' }, `T${activeRow.turn}`)
    );
    head.appendChild(meta);
    card.appendChild(head);

    // 2. Actual delivery vs capacity status pill + bounded visual meter
    const statusRow = makeEl(doc, 'div', { class: 'aeon-te-status-row' });
    statusRow.appendChild(
      makeEl(
        doc,
        'span',
        {
          class: 'aeon-te-status-pill',
          'data-outcome': fmt.outcome,
          'data-testid': 'te-status',
        },
        `${fmt.symbol} ${fmt.statusText}`
      )
    );
    const meter = makeEl(doc, 'span', {
      class: 'aeon-te-meter',
      'aria-hidden': 'true',
      'data-testid': 'te-meter',
    });
    const fill = makeEl(doc, 'span', {
      class: 'aeon-te-meter-fill',
      'data-outcome': fmt.outcome,
      style: `width: ${fmt.fillPct}%`,
    });
    meter.appendChild(fill);
    statusRow.appendChild(meter);
    card.appendChild(statusRow);

    // 3. Grounded reason / observation line
    card.appendChild(
      makeEl(
        doc,
        'p',
        {
          class: 'aeon-te-reason',
          'data-testid': 'te-reason',
          'data-reason': activeRow.reason || 'none',
        },
        fmt.groundText
      )
    );

    // 4. Single concise next-action hint
    card.appendChild(
      makeEl(doc, 'p', { class: 'aeon-te-hint', 'data-testid': 'te-hint' }, fmt.hintText)
    );

    bodyEl.appendChild(card);
    liveEl.textContent = fmt.srSummary;

    if (focusActiveTab && activeTabBtn && typeof activeTabBtn.focus === 'function') {
      activeTabBtn.focus();
    }
  }

  function render(rows) {
    if (destroyed) return;
    const prevFocusedTab =
      doc.activeElement &&
      panelEl.contains(doc.activeElement) &&
      doc.activeElement.getAttribute('role') === 'tab';

    currentRows = Array.isArray(rows)
      ? rows.map(normalizeTradeReceipt).filter((r) => r !== null)
      : [];

    renderActiveView(Boolean(prevFocusedTab));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTabListeners();
    currentRows = [];
    activeId = null;
    bodyEl.replaceChildren();
    liveEl.textContent = '';
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
  }

  // Initial honest empty render
  render([]);

  return { render, destroy };
}
