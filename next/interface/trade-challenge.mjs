// AEON D9 Optional Authored 2026 Trade Challenge Card
// Independent read-only card for existing Campaign Guide (null hides challenge in normal presets).
// Truthful observed progress: 3 actual shipment seasons, 6 net imports, 6 local food at end.
// No awards for promises, no permanent navigation, no full-screen disruption, plain text only.

export const TRADE_CHALLENGE_TARGETS = Object.freeze({
  shipmentSeasons: 3,
  netImports: 6,
  food: 6,
});

const VALID_STATUS_SET = new Set(['ongoing', 'won', 'lost']);

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

/**
 * Pure read-only normalizer for the injected 2026 Trade Challenge model.
 * Returns `null` when model is absent or malformed so normal presets stay cleanly hidden.
 *
 * @param {unknown} raw
 * @returns {{
 *   status: 'ongoing' | 'won' | 'lost',
 *   seasons: number,
 *   shipmentSeasons: number,
 *   netImports: number,
 *   food: number,
 *   horizon: number,
 *   reason: string
 * } | null}
 */
export function normalizeTradeChallengeModel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!VALID_STATUS_SET.has(raw.status)) return null;
  if (!isNonNegInt(raw.seasons) || !isNonNegInt(raw.shipmentSeasons) || !isNonNegInt(raw.food)) {
    return null;
  }
  if (typeof raw.netImports !== 'number' || !Number.isInteger(raw.netImports)) return null;
  if (!isNonNegInt(raw.horizon) || raw.horizon < 1) return null;
  if (typeof raw.reason !== 'string') return null;

  return Object.freeze({
    status: raw.status,
    seasons: raw.seasons,
    shipmentSeasons: raw.shipmentSeasons,
    netImports: raw.netImports,
    food: raw.food,
    horizon: raw.horizon,
    reason: raw.reason.trim(),
  });
}

/**
 * Pure read-only formatter applying a single Polytopia-style actionable step strictly from
 * observed challenge progress. Never awards credit for unshipped promises and shows recovery
 * or failure copy ONLY when observed in `model`.
 *
 * @param {NonNullable<ReturnType<typeof normalizeTradeChallengeModel>>} model
 */
export function formatTradeChallengeView(model) {
  const T = TRADE_CHALLENGE_TARGETS;
  const shipMet = model.shipmentSeasons >= T.shipmentSeasons;
  const impMet = model.netImports >= T.netImports;
  const foodMet = model.food >= T.food;
  const remaining = Math.max(0, model.horizon - model.seasons);

  const statusLabel =
    model.status === 'won' ? '✓ Won' : model.status === 'lost' ? '✕ Lost' : 'Ongoing';

  const criteria = Object.freeze([
    Object.freeze({
      id: 'shipments',
      met: shipMet,
      symbol: shipMet ? '✓' : '✕',
      label: `Shipments ${model.shipmentSeasons}/${T.shipmentSeasons} seasons`,
    }),
    Object.freeze({
      id: 'imports',
      met: impMet,
      symbol: impMet ? '✓' : '✕',
      label: `Net imports ${model.netImports}/${T.netImports}`,
    }),
    Object.freeze({
      id: 'food',
      met: foodMet,
      symbol: foodMet ? '✓' : '✕',
      label: `Local food ${model.food}/${T.food}`,
    }),
  ]);

  let nextStep;
  if (model.status === 'won') {
    nextStep = 'Objective achieved from actual deliveries and reserves; continue sandbox or start a new run.';
  } else if (model.status === 'lost') {
    nextStep = 'Challenge horizon ended unmet; start a fresh 2026 run or continue playing in sandbox.';
  } else if (!foodMet) {
    nextStep = `Next: Raise local food to ${T.food}+ before S${model.horizon} (currently ${model.food}).`;
  } else if (!shipMet) {
    nextStep = `Next: Complete actual shipments in ${T.shipmentSeasons - model.shipmentSeasons} more season(s) (promises do not count).`;
  } else if (!impMet) {
    nextStep = `Next: Reach ${T.netImports} actual net imports (${T.netImports - model.netImports} more needed).`;
  } else {
    nextStep = `Next: Hold ${T.food}+ local food and ${T.netImports}+ net imports through S${model.horizon} (${remaining} left).`;
  }

  const horizonText =
    model.status === 'ongoing'
      ? `S${model.seasons}/${model.horizon} · ${remaining} left`
      : `S${model.seasons}/${model.horizon}`;

  const srSummary = [
    `2026 Trade Challenge: ${statusLabel} (${horizonText}).`,
    criteria.map((c) => `${c.symbol} ${c.label}`).join(', ') + '.',
    model.reason ? `Observed: ${model.reason}` : '',
    nextStep,
  ]
    .filter(Boolean)
    .join(' ');

  return Object.freeze({
    statusLabel,
    horizonText,
    criteria,
    nextStep,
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
 * Mount the independent optional AEON D9 2026 Trade Challenge card onto `root`.
 * Passing `null` to `render(null)` hides the card cleanly for normal presets.
 * Returns `{ render(model), destroy() }`.
 *
 * @param {HTMLElement} root
 * @returns {{ render: (model: unknown) => void, destroy: () => void }}
 */
export function mountTradeChallenge(root) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountTradeChallenge requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountTradeChallenge requires a valid Document.');
  }

  const cardEl = makeEl(doc, 'section', {
    class: 'aeon-tc-card',
    role: 'region',
    'aria-label': '2026 Trade Challenge progress',
    'data-testid': 'trade-challenge-card',
    'data-state': 'hidden',
    'data-status': 'none',
  });
  cardEl.hidden = true;

  const liveEl = makeEl(doc, 'span', {
    class: 'aeon-tc-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'tc-live-status',
  });
  const bodyEl = makeEl(doc, 'div', {
    class: 'aeon-tc-body',
    'data-testid': 'trade-challenge-body',
  });

  cardEl.appendChild(liveEl);
  cardEl.appendChild(bodyEl);
  root.appendChild(cardEl);

  let destroyed = false;

  function render(rawModel) {
    if (destroyed) return;

    const model = normalizeTradeChallengeModel(rawModel);
    bodyEl.replaceChildren();

    if (!model) {
      cardEl.hidden = true;
      cardEl.setAttribute('data-state', 'hidden');
      cardEl.setAttribute('data-status', 'none');
      liveEl.textContent = '';
      return;
    }

    const view = formatTradeChallengeView(model);
    cardEl.hidden = false;
    cardEl.setAttribute('data-state', 'visible');
    cardEl.setAttribute('data-status', model.status);

    // 1. Compact Header: Title + Status pill + Horizon counter
    const head = makeEl(doc, 'div', { class: 'aeon-tc-head', 'data-testid': 'tc-header' });
    head.appendChild(
      makeEl(doc, 'span', { class: 'aeon-tc-title', 'data-testid': 'tc-title' }, '2026 Trade Challenge')
    );
    const meta = makeEl(doc, 'span', { class: 'aeon-tc-meta' });
    meta.appendChild(
      makeEl(
        doc,
        'span',
        { class: 'aeon-tc-status', 'data-status': model.status, 'data-testid': 'tc-status' },
        view.statusLabel
      )
    );
    meta.appendChild(
      makeEl(doc, 'span', { class: 'aeon-tc-horizon', 'data-testid': 'tc-horizon' }, view.horizonText)
    );
    head.appendChild(meta);
    bodyEl.appendChild(head);

    // 2. Three truthful observed criteria (actual deliveries & local food; no awards for promises)
    const criteriaRow = makeEl(doc, 'div', {
      class: 'aeon-tc-criteria',
      'data-testid': 'tc-criteria',
      'aria-label': 'Actual challenge targets: 3 shipment seasons, 6 net imports, 6 local food',
    });
    for (const c of view.criteria) {
      criteriaRow.appendChild(
        makeEl(
          doc,
          'span',
          {
            class: 'aeon-tc-pill',
            'data-met': c.met ? 'true' : 'false',
            'data-testid': `tc-target-${c.id}`,
          },
          `${c.symbol} ${c.label}`
        )
      );
    }
    bodyEl.appendChild(criteriaRow);

    // 3. Observed reason / recovery / failure line — rendered ONLY when model observes a non-empty reason
    if (model.reason.length > 0) {
      bodyEl.appendChild(
        makeEl(
          doc,
          'p',
          {
            class: 'aeon-tc-reason',
            'data-status': model.status,
            'data-testid': 'tc-reason',
            role: model.status === 'lost' ? 'alert' : 'status',
          },
          model.reason
        )
      );
    }

    // 4. Polytopia-style single concise actionable next step
    bodyEl.appendChild(
      makeEl(doc, 'p', { class: 'aeon-tc-step', 'data-testid': 'tc-next-step' }, view.nextStep)
    );

    liveEl.textContent = view.srSummary;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    bodyEl.replaceChildren();
    liveEl.textContent = '';
    if (cardEl.parentNode) {
      cardEl.parentNode.removeChild(cardEl);
    }
  }

  return { render, destroy };
}
