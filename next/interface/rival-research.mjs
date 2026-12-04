// AEON D6 Compact Read-Only Rival Research Panel
// Pure injected view-model component for existing map/diplomacy sheets.
// Separates committed research from last applied capability (no guessed actions, no hidden score).
// Plain-text DOM insertion ONLY (textContent only), zero engine internals, zero persistence, zero network.

export const RIVAL_TECH_ORDER = Object.freeze([
  'granaries',
  'surveying',
  'guilds',
  'civil-charter',
  'commons',
  'public-health',
  'paired-casting',
  'freight-scheduling',
  'field-tools',
  'industrial-logistics',
  'information-networks',
]);

export const RIVAL_TECH_LABELS = Object.freeze({
  granaries: 'Granaries',
  surveying: 'Surveying',
  guilds: 'Guilds',
  'civil-charter': 'Civil Charter',
  commons: 'Commons',
  'public-health': 'Public Health',
  'paired-casting': 'Paired Casting',
  'freight-scheduling': 'Freight Scheduling',
  'field-tools': 'Field Tools',
  'industrial-logistics': 'Industrial Logistics',
  'information-networks': 'Information Networks',
});

export const RIVAL_ERA_LABELS = Object.freeze({
  foundations: 'Foundations',
  regional: 'Regional',
  commonwealth: 'Commonwealth',
  industrial: 'Industrial',
  information: 'Information',
});

export const RIVAL_MARKERS = Object.freeze({
  2: Object.freeze({ glyph: '◆', numeral: 'II', border: 'dashed' }),
  3: Object.freeze({ glyph: '▲', numeral: 'III', border: 'dotted' }),
});

const VALID_TECH_SET = new Set(RIVAL_TECH_ORDER);
const VALID_ERA_SET = new Set(Object.keys(RIVAL_ERA_LABELS));

function isNonNegInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

function getMarker(id) {
  return RIVAL_MARKERS[id] || { glyph: '◇', numeral: String(id), border: 'dashed' };
}

/**
 * Pure read-only normalizer for an injected rival research view-model row.
 * Missing or invalid optional fields (`lastResearch`, `lastUse`) normalize to `null` (no observed event).
 *
 * @param {unknown} raw
 * @returns {{
 *   id: 2 | 3,
 *   name: string,
 *   era: 'foundations' | 'regional' | 'commonwealth' | 'industrial' | 'information',
 *   technologies: string[],
 *   lastResearch: { tech: string, turn: number } | null,
 *   lastUse: { tech: string, turn: number, label: string } | null
 * } | null}
 */
export function normalizeRivalResearchRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id;
  if (id !== 2 && id !== 3) return null;

  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  const name = rawName.length > 0 ? rawName : `Realm ${id}`;
  const era = VALID_ERA_SET.has(raw.era) ? raw.era : 'foundations';

  const techSet = new Set();
  if (Array.isArray(raw.technologies)) {
    for (const t of raw.technologies) {
      if (VALID_TECH_SET.has(t)) techSet.add(t);
    }
  }
  const technologies = RIVAL_TECH_ORDER.filter((t) => techSet.has(t));

  let lastResearch = null;
  if (
    raw.lastResearch &&
    typeof raw.lastResearch === 'object' &&
    VALID_TECH_SET.has(raw.lastResearch.tech) &&
    isNonNegInt(raw.lastResearch.turn)
  ) {
    lastResearch = Object.freeze({
      tech: raw.lastResearch.tech,
      turn: raw.lastResearch.turn,
    });
  }

  let lastUse = null;
  if (
    raw.lastUse &&
    typeof raw.lastUse === 'object' &&
    VALID_TECH_SET.has(raw.lastUse.tech) &&
    isNonNegInt(raw.lastUse.turn) &&
    typeof raw.lastUse.label === 'string' &&
    raw.lastUse.label.trim().length > 0
  ) {
    lastUse = Object.freeze({
      tech: raw.lastUse.tech,
      turn: raw.lastUse.turn,
      label: raw.lastUse.label.trim(),
    });
  }

  return Object.freeze({
    id,
    name,
    era,
    technologies: Object.freeze(technologies),
    lastResearch,
    lastUse,
  });
}

/**
 * Pure plain-text formatter separating committed research from last applied capability.
 * Never infers unrecorded events, guessed actions, or hidden scores.
 *
 * @param {ReturnType<typeof normalizeRivalResearchRow>} row
 */
export function formatRivalResearchStatus(row) {
  const marker = getMarker(row.id);
  const eraLabel = RIVAL_ERA_LABELS[row.era] || 'Foundations';
  const techNames = row.technologies.map((t) => RIVAL_TECH_LABELS[t] || t);

  const committedResearchText = row.lastResearch
    ? `Last research: ${RIVAL_TECH_LABELS[row.lastResearch.tech] || row.lastResearch.tech} (T${row.lastResearch.turn})`
    : 'No observed research yet.';

  const lastAppliedText = row.lastUse
    ? `Last applied: ${RIVAL_TECH_LABELS[row.lastUse.tech] || row.lastUse.tech} — ${row.lastUse.label} (T${row.lastUse.turn})`
    : 'No observed capability use yet.';

  const committedListText = techNames.length > 0 ? techNames.join(', ') : 'None committed';
  const srSummary = `${row.name}, ${eraLabel} era, ${row.technologies.length} of ${RIVAL_TECH_ORDER.length} technologies (${committedListText}). ${committedResearchText} ${lastAppliedText}`;

  return Object.freeze({
    marker,
    eraLabel,
    techNames: Object.freeze(techNames),
    committedResearchText,
    lastAppliedText,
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
 * Mount the compact read-only AEON D6 Rival Research panel onto `root`.
 * Returns `{ render(rows), destroy() }`.
 *
 * @param {HTMLElement} root
 * @returns {{ render: (rows: readonly unknown[] | null | undefined) => void, destroy: () => void }}
 */
export function mountRivalResearch(root) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountRivalResearch requires a valid DOM root element.');
  }

  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('mountRivalResearch requires a valid Document.');
  }

  const panelEl = makeEl(doc, 'section', {
    class: 'aeon-rr-panel',
    role: 'region',
    'aria-label': 'Observed rival research and applied capabilities',
    'data-testid': 'rival-research-panel',
    'data-state': 'empty',
  });
  const liveEl = makeEl(doc, 'span', {
    class: 'aeon-rr-sr-only',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'rr-live-status',
  });
  const bodyEl = makeEl(doc, 'div', {
    class: 'aeon-rr-body',
    'data-testid': 'rival-research-body',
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
          { class: 'aeon-rr-empty', 'data-testid': 'rival-research-empty' },
          'No rival research observed yet.'
        )
      );
      liveEl.textContent = 'No rival research observed yet.';
      return;
    }

    panelEl.setAttribute('data-state', 'populated');

    if (!currentRows.some((r) => r.id === activeId)) {
      activeId = currentRows[0].id;
    }
    const activeRow = currentRows.find((r) => r.id === activeId) || currentRows[0];
    const fmt = formatRivalResearchStatus(activeRow);
    const hasTabs = currentRows.length > 1;
    let activeTabBtn = null;

    if (hasTabs) {
      const tabList = makeEl(doc, 'div', {
        class: 'aeon-rr-tabs',
        role: 'tablist',
        'aria-label': 'Observed rival realms',
        'data-testid': 'rr-tablist',
      });
      const tabButtons = [];

      for (let i = 0; i < currentRows.length; i++) {
        const row = currentRows[i];
        const m = getMarker(row.id);
        const selected = row.id === activeRow.id;
        const btn = makeEl(doc, 'button', {
          type: 'button',
          role: 'tab',
          id: `aeon-rr-tab-${row.id}`,
          class: 'aeon-rr-tab',
          'data-testid': `rr-tab-${row.id}`,
          'data-realm': row.id,
          'aria-selected': selected ? 'true' : 'false',
          'aria-controls': 'aeon-rr-tabpanel',
          tabindex: selected ? '0' : '-1',
        });

        btn.appendChild(
          makeEl(doc, 'span', { class: 'aeon-rr-tab-name' }, `${m.glyph} ${m.numeral} ${row.name}`)
        );
        btn.appendChild(
          makeEl(
            doc,
            'span',
            { class: 'aeon-rr-tab-meta' },
            `${row.technologies.length}/${RIVAL_TECH_ORDER.length}`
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
        tabButtons.push(btn);
        tabList.appendChild(btn);
      }

      bodyEl.appendChild(tabList);
    }

    const cardAttrs = {
      id: 'aeon-rr-tabpanel',
      class: 'aeon-rr-card',
      'data-testid': 'rr-card',
      'data-realm': activeRow.id,
      ...(hasTabs ? { role: 'tabpanel', 'aria-labelledby': `aeon-rr-tab-${activeRow.id}` } : {}),
    };
    const card = makeEl(doc, 'div', cardAttrs);

    // 1. Header: non-color faction sigil + plain-text name + era + committed count
    const head = makeEl(doc, 'div', { class: 'aeon-rr-head', 'data-testid': 'rr-header' });
    const ident = makeEl(doc, 'span', {
      class: 'aeon-rr-sigil',
      'data-realm': activeRow.id,
      'data-testid': 'rr-name',
    });
    ident.textContent = `${fmt.marker.glyph} ${fmt.marker.numeral} ${activeRow.name}`;

    const meta = makeEl(doc, 'span', { class: 'aeon-rr-head-meta' });
    meta.appendChild(
      makeEl(
        doc,
        'span',
        { class: 'aeon-rr-badge', 'data-era': activeRow.era, 'data-testid': 'rr-era' },
        fmt.eraLabel
      )
    );
    meta.appendChild(
      makeEl(
        doc,
        'span',
        { class: 'aeon-rr-badge', 'data-testid': 'rr-count' },
        `${activeRow.technologies.length}/${RIVAL_TECH_ORDER.length} techs`
      )
    );
    head.appendChild(ident);
    head.appendChild(meta);
    card.appendChild(head);

    // 2. Committed Research block (strictly observed committed techs + lastResearch event)
    const committedBlock = makeEl(doc, 'div', {
      class: 'aeon-rr-block',
      'data-testid': 'rr-committed',
    });
    const techStrip = makeEl(doc, 'div', {
      class: 'aeon-rr-tech-strip',
      'data-testid': 'rr-tech-list',
    });
    techStrip.appendChild(makeEl(doc, 'span', { class: 'aeon-rr-label' }, 'Committed:'));
    if (activeRow.technologies.length === 0) {
      techStrip.appendChild(
        makeEl(
          doc,
          'span',
          { class: 'aeon-rr-chip', 'data-kind': 'empty', 'data-testid': 'rr-tech-none' },
          'None committed'
        )
      );
    } else {
      for (const techId of activeRow.technologies) {
        techStrip.appendChild(
          makeEl(
            doc,
            'span',
            {
              class: 'aeon-rr-chip',
              'data-kind': 'tech',
              'data-tech': techId,
              'data-testid': `rr-tech-${techId}`,
            },
            `✓ ${RIVAL_TECH_LABELS[techId] || techId}`
          )
        );
      }
    }
    committedBlock.appendChild(techStrip);
    committedBlock.appendChild(
      makeEl(
        doc,
        'p',
        {
          class: 'aeon-rr-line',
          'data-testid': 'rr-last-research',
          'data-observed': activeRow.lastResearch ? 'true' : 'false',
        },
        fmt.committedResearchText
      )
    );
    card.appendChild(committedBlock);

    // 3. Last Applied Capability block (separated from research target; no guessed actions)
    const appliedBlock = makeEl(doc, 'div', {
      class: 'aeon-rr-block',
      'data-testid': 'rr-applied',
    });
    appliedBlock.appendChild(
      makeEl(
        doc,
        'p',
        {
          class: 'aeon-rr-line',
          'data-testid': 'rr-last-use',
          'data-observed': activeRow.lastUse ? 'true' : 'false',
        },
        fmt.lastAppliedText
      )
    );
    card.appendChild(appliedBlock);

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
      ? rows.map(normalizeRivalResearchRow).filter((r) => r !== null)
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
