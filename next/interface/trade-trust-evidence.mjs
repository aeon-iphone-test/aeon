// AEON D8 Compact Read-Only Trade-Trust Evidence View
// Pure committed-ledger evidence component for map Realms expandable details (no permanent navigation).
// At most one indicator per partner (latest committed season), plain text only, zero predictions,
// and never implies trust decreases from food reserve, expired treaty, or capacity.

export const TRUST_REASONS = Object.freeze([
  'delivered',
  'already-counted',
  'at-cap',
  'no-eligible-delivery',
]);

const VALID_REASON_SET = new Set(TRUST_REASONS);

const TRUST_REASON_COPY = Object.freeze({
  delivered: Object.freeze({
    badge: '✓ +1 Trust',
    tone: 'gain',
    detail: (season) => `Committed delivery credited +1 trust in S${season}.`,
    action: 'Review active pact in Realms; trade trust credits at most once per season.',
  }),
  'already-counted': Object.freeze({
    badge: '· +0 Unchanged',
    tone: 'neutral',
    detail: (season) => `Trust unchanged (+0) in S${season}: trade trust was already credited this season.`,
    action: 'No trust loss occurred; additional same-season deliveries do not add extra trust.',
  }),
  'at-cap': Object.freeze({
    badge: '· +0 At Cap',
    tone: 'cap',
    detail: (season) => `Trust unchanged (+0) in S${season}: partner trust is already at its cap.`,
    action: 'No trust loss occurred; partner trust is already at maximum.',
  }),
  'no-eligible-delivery': Object.freeze({
    badge: '· +0 Unchanged',
    tone: 'muted',
    detail: (season) => `Trust unchanged (+0) in S${season}: no eligible trade delivery committed.`,
    action: 'No trust loss occurred; inspect route link or pact in Realms to enable eligible delivery.',
  }),
});

const SCOPED_CSS = `
.aeon-tte-panel{box-sizing:border-box;width:100%;color:var(--aeon-d-text,#f3efe4);font-family:var(--aeon-d-font-sans,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif)}
.aeon-tte-panel *,.aeon-tte-panel *::before,.aeon-tte-panel *::after{box-sizing:border-box}
.aeon-tte-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.aeon-tte-empty{margin:0;padding:6px 8px;border-radius:7px;border:1px solid var(--aeon-d-border,rgba(164,190,206,.25));background:rgba(255,255,255,.03);color:var(--aeon-d-muted,#b4c7d6);font-size:11.5px;line-height:1.25}
.aeon-tte-list{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.aeon-tte-item{display:flex;flex-direction:column;gap:3px}
.aeon-tte-row-btn{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;min-height:44px;min-width:44px;padding:0 9px;border-radius:8px;border:1px solid var(--aeon-d-border,rgba(164,190,206,.28));background:#132535;color:var(--aeon-d-text,#f3efe4);font:600 12px/1.15 var(--aeon-d-font-sans,system-ui,sans-serif);cursor:pointer;text-align:left;touch-action:manipulation}
.aeon-tte-row-btn[aria-expanded="true"]{border-color:#82b4dc;background:rgba(130,180,220,.14)}
.aeon-tte-row-btn:focus-visible{outline:2px solid #f2c979;outline-offset:-2px}
.aeon-tte-partner{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.aeon-tte-right{display:inline-flex;align-items:center;gap:5px;flex-shrink:0}
.aeon-tte-season{font-size:10.5px;color:var(--aeon-d-muted,#b4c7d6);white-space:nowrap}
.aeon-tte-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;border:1px solid var(--aeon-d-border,rgba(164,190,206,.3));font:700 10.5px/1.2 var(--aeon-d-font-sans,system-ui,sans-serif);white-space:nowrap}
.aeon-tte-badge[data-tone="gain"]{border-color:#68b884;background:rgba(104,184,132,.2);color:#dcf7e6}
.aeon-tte-badge[data-tone="cap"]{border-color:#82b4dc;background:rgba(130,180,220,.16);color:#dceeff}
.aeon-tte-badge[data-tone="neutral"],.aeon-tte-badge[data-tone="muted"]{border-color:rgba(164,190,206,.34);background:rgba(255,255,255,.06);color:#d0dee8}
.aeon-tte-chev{font-size:10px;color:var(--aeon-d-muted,#b4c7d6)}
.aeon-tte-detail{display:flex;flex-direction:column;gap:2px;padding:5px 8px;border-radius:7px;border:1px solid var(--aeon-d-border,rgba(164,190,206,.24));background:rgba(255,255,255,.04)}
.aeon-tte-detail-line{margin:0;font-size:11px;line-height:1.25;color:var(--aeon-d-text,#f3efe4);overflow-wrap:anywhere}
.aeon-tte-action-line{margin:0;font-size:11px;line-height:1.25;color:#f3e6c8;font-weight:600;overflow-wrap:anywhere}
@media (max-width:360px){.aeon-tte-row-btn{padding:0 7px;font-size:11.5px}.aeon-tte-badge{padding:1px 5px;font-size:10px}}
@media (max-height:430px){.aeon-tte-list{gap:3px}.aeon-tte-detail{padding:4px 7px;gap:2px}.aeon-tte-detail-line,.aeon-tte-action-line{font-size:10.5px;line-height:1.15}}
`;

const styleRefCounts = new WeakMap();

function retainStyles(doc) {
  if (!doc || !doc.head || typeof doc.createElement !== 'function') return () => {};
  let entry = styleRefCounts.get(doc);
  if (!entry) {
    const existing =
      typeof doc.querySelector === 'function' ? doc.querySelector('style[data-aeon-tte="1"]') : null;
    const el = existing || doc.createElement('style');
    if (!existing) {
      el.setAttribute('data-aeon-tte', '1');
      el.textContent = SCOPED_CSS;
      doc.head.appendChild(el);
    }
    entry = { el, count: 0, owned: !existing };
    styleRefCounts.set(doc, entry);
  }
  entry.count += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const cur = styleRefCounts.get(doc);
    if (!cur) return;
    cur.count -= 1;
    if (cur.count <= 0) {
      if (cur.owned && cur.el.parentNode) cur.el.parentNode.removeChild(cur.el);
      styleRefCounts.delete(doc);
    }
  };
}

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

/**
 * Strictly validates a committed trade-trust ledger row.
 * Rejects malformed rows or contradictory delta/reason pairs so fabricated claims cannot render.
 *
 * @param {unknown} raw
 * @returns {{
 *   id: string,
 *   partner: string,
 *   season: number,
 *   delta: 0 | 1,
 *   reason: 'delivered' | 'already-counted' | 'at-cap' | 'no-eligible-delivery'
 * } | null}
 */
export function normalizeTradeTrustRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const partner = typeof raw.partner === 'string' ? raw.partner.trim() : '';
  if (!id || !partner) return null;
  if (!isNonNegInt(raw.season)) return null;
  if (raw.delta !== 0 && raw.delta !== 1) return null;
  if (!VALID_REASON_SET.has(raw.reason)) return null;

  // Enforce strict epistemic consistency: only 'delivered' may carry delta 1; non-gain reasons carry delta 0.
  if (raw.delta === 1 && raw.reason !== 'delivered') return null;
  if (raw.delta === 0 && raw.reason === 'delivered') return null;

  return Object.freeze({
    id,
    partner,
    season: raw.season,
    delta: raw.delta,
    reason: raw.reason,
  });
}

/**
 * Groups committed ledger rows to at most ONE indicator per partner, keeping the latest committed event
 * (highest `season`; later ledger entry breaks equal-season ties). Preserves partner order of first appearance.
 *
 * @param {readonly unknown[] | null | undefined} rows
 */
export function groupLatestTrustByPartner(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const byPartner = new Map();
  const order = [];

  for (let i = 0; i < rows.length; i++) {
    const norm = normalizeTradeTrustRow(rows[i]);
    if (!norm) continue;
    const prev = byPartner.get(norm.partner);
    if (!prev) {
      byPartner.set(norm.partner, { row: norm, index: i });
      order.push(norm.partner);
    } else if (norm.season > prev.row.season || (norm.season === prev.row.season && i > prev.index)) {
      byPartner.set(norm.partner, { row: norm, index: i });
    }
  }

  return order.map((partner) => byPartner.get(partner).row);
}

/**
 * Pure plain-text formatter for a single partner's latest committed trade-trust ledger entry.
 * Produces factual non-predictive text and never implies trust decreases.
 *
 * @param {ReturnType<typeof normalizeTradeTrustRow>} row
 */
export function formatTradeTrustEvidence(row) {
  const meta = TRUST_REASON_COPY[row.reason];
  const detailText = meta.detail(row.season);
  const actionText = meta.action;
  const srSummary = `${row.partner}, Season ${row.season}: ${meta.badge}. ${detailText} ${actionText}`;

  return Object.freeze({
    badge: meta.badge,
    tone: meta.tone,
    detailText,
    actionText,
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
 * Mount compact read-only AEON D8 Trade-Trust Evidence onto `root`.
 * Returns `{ render(rows), destroy() }`.
 *
 * @param {HTMLElement} root
 * @returns {{ render: (rows: readonly unknown[] | null | undefined) => void, destroy: () => void }}
 */
export function mountTradeTrustEvidence(root) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountTradeTrustEvidence requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountTradeTrustEvidence requires a valid Document.');
  }

  const releaseStyles = retainStyles(doc);

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-tte-panel',
    role: 'region',
    'aria-label': 'Committed trade trust evidence',
    'data-testid': 'trade-trust-panel',
    'data-state': 'empty',
  });
  const liveEl = makeEl(doc, 'span', {
    class: 'aeon-tte-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'tte-live-status',
  });
  const bodyEl = makeEl(doc, 'div', {
    class: 'aeon-tte-body',
    'data-testid': 'trade-trust-body',
  });

  panelEl.appendChild(liveEl);
  panelEl.appendChild(bodyEl);
  root.appendChild(panelEl);

  let destroyed = false;
  let groupedRows = [];
  let expandedPartner = null;
  let listenerCleanups = [];

  function clearListeners() {
    for (const off of listenerCleanups) off();
    listenerCleanups = [];
  }

  function renderView(focusPartner) {
    if (destroyed) return;
    clearListeners();
    bodyEl.replaceChildren();

    if (groupedRows.length === 0) {
      expandedPartner = null;
      panelEl.setAttribute('data-state', 'empty');
      bodyEl.appendChild(
        makeEl(
          doc,
          'p',
          { class: 'aeon-tte-empty', 'data-testid': 'tte-empty' },
          'No committed trade-trust ledger entries yet.'
        )
      );
      liveEl.textContent = 'No committed trade-trust ledger entries yet.';
      return;
    }

    panelEl.setAttribute('data-state', 'populated');

    // Stale partner removal: drop expanded state if partner is no longer present
    if (expandedPartner !== null && !groupedRows.some((r) => r.partner === expandedPartner)) {
      expandedPartner = null;
    }

    const listEl = makeEl(doc, 'ul', {
      class: 'aeon-tte-list',
      'data-testid': 'tte-list',
    });
    const rowButtons = [];
    let focusTargetBtn = null;

    for (let i = 0; i < groupedRows.length; i++) {
      const row = groupedRows[i];
      const fmt = formatTradeTrustEvidence(row);
      const isExpanded = row.partner === expandedPartner;
      const detailId = `aeon-tte-detail-${i}`;

      const li = makeEl(doc, 'li', {
        class: 'aeon-tte-item',
        'data-testid': `tte-item-${i}`,
        'data-partner': row.partner,
      });

      const btn = makeEl(doc, 'button', {
        type: 'button',
        class: 'aeon-tte-row-btn',
        'data-testid': `tte-partner-btn-${i}`,
        'data-partner': row.partner,
        'data-reason': row.reason,
        'data-delta': String(row.delta),
        'aria-expanded': isExpanded ? 'true' : 'false',
        'aria-controls': detailId,
      });

      btn.appendChild(makeEl(doc, 'span', { class: 'aeon-tte-partner', 'data-testid': `tte-partner-name-${i}` }, row.partner));

      const right = makeEl(doc, 'span', { class: 'aeon-tte-right' });
      right.appendChild(makeEl(doc, 'span', { class: 'aeon-tte-season', 'data-testid': `tte-season-${i}` }, `S${row.season}`));
      right.appendChild(
        makeEl(
          doc,
          'span',
          { class: 'aeon-tte-badge', 'data-tone': fmt.tone, 'data-testid': `tte-badge-${i}` },
          fmt.badge
        )
      );
      right.appendChild(makeEl(doc, 'span', { class: 'aeon-tte-chev', 'aria-hidden': 'true' }, isExpanded ? '▴' : '▾'));
      btn.appendChild(right);

      const onClick = () => {
        if (destroyed) return;
        expandedPartner = isExpanded ? null : row.partner;
        renderView(row.partner);
      };
      const onKeyDown = (e) => {
        if (destroyed) return;
        let nextIdx = -1;
        if (e.key === 'ArrowDown') nextIdx = (i + 1) % groupedRows.length;
        else if (e.key === 'ArrowUp') nextIdx = (i - 1 + groupedRows.length) % groupedRows.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = groupedRows.length - 1;
        else if (e.key === 'Escape' && expandedPartner !== null) {
          e.preventDefault();
          expandedPartner = null;
          renderView(row.partner);
          return;
        }
        if (nextIdx !== -1) {
          e.preventDefault();
          const target = rowButtons[nextIdx];
          if (target && typeof target.focus === 'function') target.focus();
        }
      };

      btn.addEventListener('click', onClick);
      btn.addEventListener('keydown', onKeyDown);
      listenerCleanups.push(() => {
        btn.removeEventListener('click', onClick);
        btn.removeEventListener('keydown', onKeyDown);
      });

      if (focusPartner && row.partner === focusPartner) {
        focusTargetBtn = btn;
      }
      rowButtons.push(btn);
      li.appendChild(btn);

      if (isExpanded) {
        const detailEl = makeEl(doc, 'div', {
          id: detailId,
          class: 'aeon-tte-detail',
          'data-testid': 'tte-detail',
          'data-partner': row.partner,
          'data-reason': row.reason,
        });
        detailEl.appendChild(
          makeEl(doc, 'p', { class: 'aeon-tte-detail-line', 'data-testid': 'tte-detail-text' }, fmt.detailText)
        );
        detailEl.appendChild(
          makeEl(doc, 'p', { class: 'aeon-tte-action-line', 'data-testid': 'tte-action-text' }, fmt.actionText)
        );
        li.appendChild(detailEl);
        liveEl.textContent = fmt.srSummary;
      }

      listEl.appendChild(li);
    }

    if (expandedPartner === null) {
      liveEl.textContent = groupedRows
        .map((r) => `${r.partner} S${r.season} ${formatTradeTrustEvidence(r).badge}`)
        .join('; ');
    }

    bodyEl.appendChild(listEl);

    if (focusTargetBtn && typeof focusTargetBtn.focus === 'function') {
      focusTargetBtn.focus();
    }
  }

  function render(rows) {
    if (destroyed) return;
    const focusedPartner =
      doc.activeElement &&
      panelEl.contains(doc.activeElement) &&
      typeof doc.activeElement.getAttribute === 'function'
        ? doc.activeElement.getAttribute('data-partner')
        : null;

    groupedRows = groupLatestTrustByPartner(rows);
    renderView(focusedPartner);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearListeners();
    groupedRows = [];
    expandedPartner = null;
    bodyEl.replaceChildren();
    liveEl.textContent = '';
    if (panelEl.parentNode) {
      panelEl.parentNode.removeChild(panelEl);
    }
    releaseStyles();
  }

  // Initial empty render
  render([]);

  return { render, destroy };
}
