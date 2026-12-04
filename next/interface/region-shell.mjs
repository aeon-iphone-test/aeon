// AEON D2 Regional Institutions & Scarcity — Contextual Map-First Shell (wraps mountDepthShell, zero hidden economics)

import { mountDepthShell, summarizeWarnings, formatSeasonClock } from './depth-shell.mjs';

export const REGION_VERSION = 6;
export const REGION_RULESET = 'aeon-region-d2.1';

export const REGION_TAX_BANDS = Object.freeze([
  Object.freeze({ id: 'low', label: 'Low', hint: 'Lower receipts; lighter burden during food stress.' }),
  Object.freeze({ id: 'standard', label: 'Standard', hint: 'Balanced receipts from working & shipping activity.' }),
  Object.freeze({ id: 'high', label: 'High', hint: 'Higher receipts; stability falls relative to standard tax even when meals are covered.' }),
]);

export const REGION_PROGRAMS = Object.freeze([
  Object.freeze({ id: 'granary', label: 'Granary', role: 'Household food reserve & relief framing' }),
  Object.freeze({ id: 'roads', label: 'Roads', role: 'Working-route transport support' }),
  Object.freeze({ id: 'clinic', label: 'Clinic', role: 'Offsets food-stress stability loss' }),
]);

export const ROUTE_SIGNAL_INFO = Object.freeze({
  flowing: Object.freeze({
    label: 'Flowing',
    tone: 'ok',
    description: 'Actual units delivered last season.',
  }),
  'source-reserve': Object.freeze({
    label: 'Source Reserve',
    tone: 'warn',
    description: 'Read-only post-turn clue: origin holding local reserve.',
  }),
  'destination-reserve': Object.freeze({label:'Reserve Met',tone:'info',description:'At close, the destination already holds its planned reserve.'}),
  'destination-full': Object.freeze({
    label: 'Dest. Full',
    tone: 'warn',
    description: 'Read-only post-turn clue: destination stock at storage cap.',
  }),
  'capacity-budget': Object.freeze({
    label: 'Capacity Cap',
    tone: 'warn',
    description: 'Read-only post-turn clue: route throughput limit reached.',
  }),
  idle: Object.freeze({
    label: 'Idle',
    tone: 'info',
    description: 'Read-only post-turn clue: no evidenced transfer cause.',
  }),
});

const STOCK_LABELS = {
  food: 'Food',
  timber: 'Timber',
  ore: 'Ore',
  tools: 'Tools',
};

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function formatRouteSignal(signal) {
  return ROUTE_SIGNAL_INFO[signal] || ROUTE_SIGNAL_INFO.idle;
}

export function reconcileCivicReport(civic) {
  const rep = civic.report;
  const net = rep.receipts - rep.spent;
  const reliefEntries = Object.entries(rep.relief || {}).filter(([, v]) => Number(v) > 0);
  const reliefSummary =
    reliefEntries.length > 0
      ? reliefEntries.map(([k, v]) => `${STOCK_LABELS[k] || k} ${v}`).join(', ')
      : '0 (no extra V5 stock transfer)';
  return {
    receipts: rep.receipts,
    spent: rep.spent,
    net,
    administration: rep.administration,
    treasury: civic.treasury,
    stability: civic.stability,
    funded: rep.funded,
    deferred: rep.deferred,
    reliefSummary,
    hasRelief: reliefEntries.length > 0,
  };
}

export function getTownQuotes(regionState, townId) {
  const quotes = regionState.civic?.report?.quotes || [];
  return quotes.filter((q) => q.town === townId);
}

export function getRouteDelivery(regionState, routeId) {
  const deliveries = regionState.civic?.report?.deliveries || [];
  return deliveries.find((d) => d.route === routeId) || null;
}

// A full store observed at close does not prove which earlier event limited a load.
export function describePartialStock(route,delivery,state,storageCap){
 if(!Number.isSafeInteger(storageCap)||storageCap<=0||delivery?.route!==route.id||
    delivery.signal!=='flowing'||delivery.units!==route.lastShipped||delivery.capacity!==route.capacity||
    delivery.units<=0||delivery.units>=delivery.capacity)return '';
 const receiver=state.towns.find(town=>town.id===route.to);
 const label=STOCK_LABELS[route.good]?.toLowerCase();
 if(!receiver||!label||receiver.stocks[route.good]!==storageCap)return '';
 return receiver.name+' closed with '+storageCap+'/'+storageCap+' '+label+'.';
}


/**
 * Polytopia-inspired single actionable regional summary: one concise tap target,
 * zero dense dashboard or grid default; expands deliberate detail on demand.
 */
export function buildActionableRegionalSummary(regionState) {
  const { base, civic } = regionState;
  const rep = civic.report;
  const warnings = summarizeWarnings(base);
  const hunger = warnings.find((w) => w.warning === 'hunger');
  if (hunger) {
    return {
      tone: 'danger',
      label: `⚠ Low food reserve: ${hunger.town.name}`,
      detail: `${hunger.town.name} has less stored food than next season’s needs before new supply. This reserve warning can lower stability even if meals were covered. Inspect the town or review Granary and Tax.`,
      action: { kind: 'town', tileId: hunger.town.tile },
    };
  }

  if (civic.stability < 55) {
    return {
      tone: 'danger',
      label: `⚠ Stability ${civic.stability} · Policy`,
      detail: `Regional stability is ${civic.stability}. Review Tax band or Clinic priority.`,
      action: { kind: 'policy', tab: 'tax' },
    };
  }

  if (rep.deferred.length > 0) {
    const first = REGION_PROGRAMS.find((p) => p.id === rep.deferred[0]);
    return {
      tone: 'warn',
      label: `Deferred: ${first ? first.label : rep.deferred[0]}`,
      detail: `${rep.deferred.length} prioritized program deferred under treasury/admin budget. Review Policy.`,
      action: { kind: 'policy', tab: 'tax' },
    };
  }

  const stalledDelivery = rep.deliveries.find((d) => d.signal !== 'flowing');
  if (stalledDelivery) {
    const sig = formatRouteSignal(stalledDelivery.signal);
    return {
      tone: 'warn',
      label: `Route ${sig.label} · Inspect`,
      detail: `Route #${stalledDelivery.route} shipped ${stalledDelivery.units}/${stalledDelivery.capacity} (${sig.label}).`,
      action: { kind: 'route', routeId: stalledDelivery.route },
    };
  }

  if (warnings.length > 0) {
    const top = warnings[0];
    return {
      tone: 'warn',
      label: `⚠ ${top.label}: ${top.town.name}`,
      detail: `${top.town.name}: ${top.hint}.`,
      action: { kind: 'town', tileId: top.town.tile },
    };
  }

  const net = rep.receipts - rep.spent;
  const netStr = net >= 0 ? `+${net}` : `${net}`;
  return {
    tone: 'ok',
    label: `Policy · ${capitalize(civic.tax)} · Net ${netStr}`,
    detail: `Treasury ${civic.treasury}, Stability ${civic.stability}, ${rep.funded.length}/${civic.priorities.length} funded.`,
    action: { kind: 'policy', tab: 'tax' },
  };
}

/**
 * Mount the AEON D2 Regional Institutions & Scarcity shell over the D1 map.
 * Returns a callable teardown function (`() => void`).
 *
 * @param {HTMLElement} root
 * @param {import('../region-contracts.mts').RegionPort} port
 * @param {{ mode?: 'live' | 'preview', previewLabel?: string }} [options]
 */
export function mountRegionShell(root, port, options = {}) {
  if (!root) throw new Error('mountRegionShell requires a root element.');
  if (
    !port ||
    typeof port.snapshot !== 'function' ||
    typeof port.submit !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountRegionShell requires a valid RegionPort (snapshot, submit, subscribe).');
  }

  let regionState = port.snapshot();
  if (
    !regionState ||
    regionState.version !== REGION_VERSION ||
    regionState.ruleset !== REGION_RULESET ||
    !regionState.base ||
    regionState.base.version !== 5 ||
    !regionState.civic ||
    !regionState.civic.report
  ) {
    throw new Error(
      `mountRegionShell requires a RegionState (version === ${REGION_VERSION}, ruleset === '${REGION_RULESET}', base.version === 5, civic.report).`
    );
  }

  const polityExt = options.polityExtension || null;
  const displayedCivic = () => {
    const civic = regionState.civic, treasury = options.readSettledTreasury?.(regionState.base.turn);
    return Number.isSafeInteger(treasury) && treasury >= 0 && treasury !== civic.treasury ? {...civic, treasury} : civic;
  };
  let policyTab = 'tax'; // 'tax' | 'receipts' | 'realms'
  let treasuryPill = null;
  let treasuryVal = null;
  let stabilityPill = null;
  let stabilityVal = null;
  let actionChipBtn = null;
  let actionChipLabel = null;
  let policyDockBtn = null;
  let policyDockShort = null;
  let policyDockLong = null;
  let currentSummaryAction = null;

  // Adapt RegionPort -> DepthPort for the underlying D1 map shell (zero duplicated map code)
  const basePortAdapter = {
    snapshot: () => regionState.base,
    submit(command) {
      const res = port.submit(command);
      if (res && res.ok) {
        regionState = res.state;
        return { ok: true, state: res.state.base };
      }
      return res;
    },
    subscribe(observer) {
      return port.subscribe((nextRegionState) => {
        if (!nextRegionState) return;
        regionState = nextRegionState;
        observer(nextRegionState.base);
      });
    },
  };

  function submitCivic(command, api) {
    const res = port.submit(command);
    if (!res || !res.ok) {
      const msg = (res && res.reason) || 'Policy change could not be applied.';
      api.setInlineError(msg);
      api.announce(msg, true);
      api.syncAll();
      return res;
    }
    regionState = res.state;
    api.clearInlineError();
    if (command.type === 'set-tax') {
      api.showToast(`Tax band set to ${capitalize(command.band)}.`, 'ok');
    } else if (command.type === 'set-programs') {
      const labels = command.priorities.map((id, i) => `#${i + 1} ${capitalize(id)}`);
      api.showToast(
        labels.length > 0 ? `Program order: ${labels.join(' · ')}` : 'All public programs paused.',
        'ok'
      );
    }
    api.syncAll();
    return res;
  }

  const extension = {
    shellClass: polityExt?.shellClass ? `aeon-r-shell ${polityExt.shellClass}` : 'aeon-r-shell',
    hideBaseWarningChip: true,
    drawMapOverlay: polityExt?.drawMapOverlay,
    interceptTileSheet: polityExt?.interceptTileSheet,
    renderTileExtras: polityExt?.renderTileExtras,
    previewNoteText(label) {
      if (polityExt?.previewNoteText) return polityExt.previewNoteText(label);
      return `${label}: local deterministic mock RegionPort (V6 / ${REGION_RULESET}) for interface development only (not real regionEngine or regionRules).`;
    },
    mountHudExtras(hudLeft, _hudRight, api) {
      const wrap = api.createEl('div', { class: 'aeon-r-hud-civic', 'aria-label': 'Regional treasury and stability' });
      treasuryPill = api.createEl('span', { class: 'aeon-r-pill', 'data-kind': 'treasury', 'data-testid': 'hud-treasury' });
      treasuryVal = api.createEl('strong', {}, '0');
      treasuryPill.append(document.createTextNode('¤'), treasuryVal);

      stabilityPill = api.createEl('span', { class: 'aeon-r-pill', 'data-kind': 'stability', 'data-testid': 'hud-stability' });
      stabilityVal = api.createEl('strong', {}, '0');
      stabilityPill.append(document.createTextNode('Stb '), stabilityVal);

      wrap.append(treasuryPill, stabilityPill);
      hudLeft.appendChild(wrap);
      if (polityExt?.mountHudExtras) polityExt.mountHudExtras(hudLeft, _hudRight, api);
    },
    mountFloatingExtras(floatingTop, api) {
      actionChipBtn = api.createEl('button', {
        type: 'button',
        class: 'aeon-d-btn aeon-r-action-chip',
        'data-testid': 'regional-summary-btn',
      });
      actionChipLabel = api.createEl('span', { class: 'aeon-r-action-label' }, 'Policy');
      const arrow = api.createEl('span', { class: 'aeon-r-action-arrow', 'aria-hidden': 'true' }, '→');
      actionChipBtn.append(actionChipLabel, arrow);
      actionChipBtn.addEventListener('click', () => {
        if (!currentSummaryAction) return;
        if (currentSummaryAction.kind === 'policy') {
          policyTab = currentSummaryAction.tab || 'tax';
          api.setOverlay('extension', true);
        } else if (currentSummaryAction.kind === 'guide') {
          policyTab = 'guide';
          api.setOverlay('extension', true);
        } else if (currentSummaryAction.kind === 'town') {
          api.selectTile(currentSummaryAction.tileId, {
            openSheet: true,
            focusControl: true,
            pan: true,
            tab: currentSummaryAction.tab || 'work',
          });
        } else if (currentSummaryAction.kind === 'tile') {
          api.selectTile(currentSummaryAction.tileId, {
            openSheet: true,
            focusControl: true,
            pan: true,
            tab: currentSummaryAction.tab || null,
          });
        } else if (currentSummaryAction.kind === 'route') {
          api.selectRoute(currentSummaryAction.routeId, { openSheet: true, focusControl: true, pan: true });
        }
      });
      floatingTop.insertBefore(actionChipBtn, floatingTop.firstChild);
      if (polityExt?.mountFloatingExtras) {
        polityExt.mountFloatingExtras(floatingTop, api, (tab) => {
          policyTab = tab;
          api.setOverlay('extension', true);
        });
      }
    },
    mountDockControl(api) {
      policyDockBtn = api.createEl('button', {
        type: 'button',
        class: 'aeon-d-btn aeon-r-policy-btn',
        'data-testid': 'open-policy-btn',
        'aria-label':
          polityExt?.dockAriaLabel ||
          (polityExt ? 'Open regional policy and realms diplomacy' : 'Open regional policy and public services'),
        'aria-expanded': 'false',
        title: polityExt?.dockTitle || (polityExt ? 'Policy & Realms (P / D)' : 'Regional Policy & Services (P)'),
      });
      policyDockShort = api.createEl('span', { class: 'aeon-r-policy-short' }, polityExt ? 'Realm' : 'Policy');
      policyDockLong = api.createEl('span', { class: 'aeon-r-policy-long' }, 'Policy · Std');
      policyDockBtn.append(policyDockShort, policyDockLong);
      policyDockBtn.addEventListener('click', () => {
        if (api.getActiveOverlay() === 'extension' && policyTab !== 'guide') {
          api.closeOverlay();
        } else {
          if (policyTab === 'guide') policyTab = 'tax';
          api.setOverlay('extension', true);
        }
      });
      return policyDockBtn;
    },
    syncHud(_baseState, api) {
      const c = displayedCivic();
      const rep = c.report;
      if (treasuryVal && treasuryPill) {
        treasuryVal.textContent = String(c.treasury);
        treasuryPill.setAttribute('aria-label', `Regional treasury: ${c.treasury}`);
        if (c.treasury <= 0 && rep.deferred.length > 0) treasuryPill.setAttribute('data-tone', 'warn');
        else treasuryPill.removeAttribute('data-tone');
      }
      if (stabilityVal && stabilityPill) {
        stabilityVal.textContent = String(c.stability);
        stabilityPill.setAttribute('aria-label', `Regional stability: ${c.stability}`);
        if (c.stability < 55) stabilityPill.setAttribute('data-tone', 'danger');
        else if (c.stability < 70) stabilityPill.setAttribute('data-tone', 'warn');
        else stabilityPill.removeAttribute('data-tone');
      }
      if (policyDockBtn && policyDockLong) {
        policyDockLong.textContent = polityExt ? `Realm · ${capitalize(c.tax)}` : `Policy · ${capitalize(c.tax)}`;
        policyDockBtn.setAttribute('aria-expanded', api.getActiveOverlay() === 'extension' ? 'true' : 'false');
      }
      if (polityExt?.syncHud) polityExt.syncHud(_baseState, api);
      if (actionChipBtn && actionChipLabel) {
        const baseSummary = buildActionableRegionalSummary({...regionState,civic:displayedCivic()});
        const summary = polityExt?.buildSummary ? polityExt.buildSummary(regionState, baseSummary) : baseSummary;
        currentSummaryAction = summary.action;
        actionChipLabel.textContent = summary.label;
        actionChipBtn.setAttribute('data-tone', summary.tone);
        actionChipBtn.setAttribute('aria-label', summary.detail);
        actionChipBtn.setAttribute('title', summary.detail);
        actionChipBtn.hidden = api.getActiveOverlay() !== 'none';
      }
    },
    summarizeAdvance(baseState) {
      const clock = formatSeasonClock(baseState.turn);
      const rec = reconcileCivicReport(regionState.civic);
      const netStr = rec.net >= 0 ? `+${rec.net}` : `${rec.net}`;
      const warnings = summarizeWarnings(baseState);
      const parts = [
        `${clock.short}`,
        `Rec +${rec.receipts}/−${rec.spent} (Net ${netStr})`,
        `Stb ${rec.stability}`,
      ];
      if (rec.deferred.length > 0) parts.push(`${rec.deferred.length} deferred`);
      if (warnings.length > 0) parts.push(`⚠ ${warnings[0].label}`);
      const tone =
        warnings.some((w) => w.severity === 'danger') || rec.stability < 55
          ? 'danger'
          : rec.deferred.length > 0 || warnings.length > 0
            ? 'warn'
            : 'ok';
      const baseToast = { text: parts.join(' · '), tone };
      return polityExt?.summarizeAdvance ? polityExt.summarizeAdvance(baseState, baseToast) : baseToast;
    },
    renderRouteExtras(route, baseState, api) {
      const delivery = getRouteDelivery(regionState, route.id);
      if (!delivery) return null;
      const sig = formatRouteSignal(delivery.signal);
      return api.createEl(
        'p',
        {
          class: 'aeon-r-delivery-card',
          'data-testid': 'route-delivery-signal',
          'data-signal': delivery.signal,
        },
        `Actual shipped: ${delivery.units}/${delivery.capacity} · ${sig.label} — ${describePartialStock(route,delivery,baseState,options.freightStorageCap)||sig.description}`
      );
    },
    renderTownExtras(town, _baseState, api) {
      const quotes = getTownQuotes(regionState, town.id);
      if (quotes.length === 0) return null;
      const strip = api.createEl('div', {
        class: 'aeon-r-quote-strip',
        'data-testid': 'town-quote-strip',
        'aria-label': 'Bounded scarcity quote index (25 to 400, 100 neutral, not market price)',
        title: 'Scarcity quote index [25–400], 100 neutral (derived from stock vs reserve, not market-clearing price)',
      });
      strip.appendChild(api.createEl('span', { style: 'color:var(--aeon-d-muted)' }, 'Quotes (100=avg):'));
      for (const q of quotes) {
        const pressure = q.index >= 120 ? 'scarce' : q.index <= 85 ? 'surplus' : 'neutral';
        strip.appendChild(
          api.createEl(
            'span',
            {
              class: 'aeon-r-quote-item',
              'data-pressure': pressure,
              'data-testid': `town-quote-${q.good}`,
            },
            `${STOCK_LABELS[q.good] || q.good} ${q.index} (${q.stock}/${q.reserve})`
          )
        );
      }
      return strip;
    },
    renderCustomSheet(sheetEl, api, focusControl, keepTab = false) {
      const prevActive =
        typeof document !== 'undefined' && sheetEl.contains(document.activeElement)
          ? document.activeElement.getAttribute('data-testid')
          : null;
      const restoreInner = () => {
        if (focusControl || keepTab || !prevActive || sheetEl.hidden) return;
        const same = sheetEl.querySelector(`[data-testid="${prevActive}"]`);
        if (same && typeof same.focus === 'function') same.focus();
      };

      const c = displayedCivic();
      const rec = reconcileCivicReport(c);
      const err = api.getInlineError();

      sheetEl.innerHTML = '';

      if (policyTab === 'guide' && polityExt?.renderGuideSheet) {
        polityExt.renderGuideSheet(sheetEl, api, focusControl, restoreInner, (tab) => {
          policyTab = tab;
          api.clearInlineError();
          extension.renderCustomSheet(sheetEl, api, true);
        });
        return;
      }

      sheetEl.setAttribute('aria-label', 'Regional policy, taxation, and public services');

      // Header
      const headerMeta = polityExt?.getSheetHeaderMeta ? polityExt.getSheetHeaderMeta(policyTab) : null;
      const header = api.createEl('div', { class: 'aeon-d-sheet-header' });
      const titles = api.createEl('div', { class: 'aeon-d-sheet-titles' });
      titles.append(
        api.createEl(
          'h2',
          { class: 'aeon-d-sheet-title', 'data-testid': 'policy-sheet-title' },
          headerMeta?.title || 'Regional Policy'
        ),
        api.createEl(
          'p',
          { class: 'aeon-d-sheet-sub', 'data-testid': 'policy-sheet-sub' },
          headerMeta?.sub ||
            `Treasury ¤${rec.treasury} · Stability ${rec.stability} · Admin ${rec.administration} · +${rec.receipts}/−${rec.spent}`
        )
      );
      const closeBtn = api.createEl(
        'button',
        {
          type: 'button',
          class: 'aeon-d-btn aeon-d-btn-icon',
          'data-testid': 'close-sheet-btn',
          'aria-label': 'Close regional policy panel',
        },
        '×'
      );
      closeBtn.addEventListener('click', () => api.closeOverlay());
      header.append(titles, closeBtn);
      sheetEl.appendChild(header);

      // 2, 3, or 4 compact tabs: Tax | Receipts [| Realms] [| Tech]
      const hasTechTab = Boolean(polityExt?.renderTechTab);
      const hasRealmsTab = Boolean(polityExt?.renderRealmsTab);
      const tabsClass = hasTechTab
        ? 'aeon-d-tabs aeon-e-tabs-4'
        : hasRealmsTab
          ? 'aeon-d-tabs aeon-p-tabs-3'
          : 'aeon-d-tabs';
      const tabs = api.createEl('div', {
        class: tabsClass,
        role: 'tablist',
        'aria-label': 'Regional policy sections',
      });
      const choices=[
        ['tax',hasRealmsTab||hasTechTab?'Tax':'Tax & Services','Tax and services'],
        ['receipts',hasTechTab?'Rec':hasRealmsTab?'Receipts':'Receipts & Quotes','Receipts and quotes'],
        ...(hasRealmsTab?[['realms','Realms','Realms']]:[]),
        ...(hasTechTab?[['tech','Tech','Technology']]:[]),
      ];
      if (!choices.some(([key])=>key===policyTab)) policyTab='tax';
      const controls = [];
      const panes = new Map();
      function activatePolicyTab(key) {
        if (policyTab===key) return;
        policyTab=key;
        api.clearInlineError();
        extension.renderCustomSheet(sheetEl,api,false,true);
        sheetEl.querySelector('[data-testid="tab-policy-'+key+'"]')?.focus({preventScroll:true});
      }
      for (const [key,text,name] of choices) {
        const selected=key===policyTab,tabId='aeon-policy-tab-'+key,panelId='aeon-policy-panel-'+key;
        const button=api.createEl('button',{
          type:'button',role:'tab',class:'aeon-d-btn aeon-d-tab-btn',id:tabId,
          'data-testid':'tab-policy-'+key,'aria-label':name,'aria-controls':panelId,
          'aria-selected':selected?'true':'false',tabindex:selected?'0':'-1',
        },text);
        button.addEventListener('click',()=>activatePolicyTab(key));
        tabs.appendChild(button);
        controls.push(button);
        panes.set(key,api.createEl('section',{
          class:'aeon-d-policy-panel',role:'tabpanel',tabindex:'0',id:panelId,
          'aria-labelledby':tabId,...(selected?{}:{hidden:'true'}),
        }));
      }
      tabs.addEventListener('keydown',e=>{
        const ix=controls.indexOf(e.target),n=controls.length;
        if (ix<0||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing) return;
        const to=e.key==='Home'?0:e.key==='End'?n-1:e.key==='ArrowRight'?(ix+1)%n:e.key==='ArrowLeft'?(ix+n-1)%n:null;
        if(to===null)return;
        e.preventDefault();
        e.stopPropagation();
        activatePolicyTab(choices[to][0]);
      });
      sheetEl.appendChild(tabs);
      for(const pane of panes.values())sheetEl.appendChild(pane);
      const policyPanel=panes.get(policyTab);

      if (policyTab === 'tech' && hasTechTab) {
        polityExt.renderTechTab(policyPanel, api, focusControl, restoreInner);
        return;
      }
      if (policyTab === 'realms' && hasRealmsTab) {
        polityExt.renderRealmsTab(policyPanel, api, focusControl, restoreInner);
        return;
      }

      if (policyTab === 'tax') {
        // Tax Band 3-button row
        const taxGrid = api.createEl('div', {
          class: 'aeon-r-tax-grid',
          role: 'group',
          'aria-label': 'Regional tax band',
        });
        let activeTaxBtn = null;
        for (const band of REGION_TAX_BANDS) {
          const pressed = c.tax === band.id;
          const btn = api.createEl(
            'button',
            {
              type: 'button',
              class: 'aeon-d-btn',
              'data-testid': `tax-${band.id}`,
              'aria-pressed': pressed ? 'true' : 'false',
              title: band.hint,
            },
            `Tax: ${band.label}`
          );
          btn.addEventListener('click', () => submitCivic({ type: 'set-tax', band: band.id }, api));
          if (pressed) activeTaxBtn = btn;
          taxGrid.appendChild(btn);
        }
        policyPanel.appendChild(taxGrid);
        policyPanel.appendChild(api.createEl('p', {class:'aeon-d-note','data-testid':'freight-policy-costs'},
          'High taxes reduce stability even when meals are covered. Funded Roads support stability when routes carry goods; they do not increase domestic capacity.'));

        // Ordered 3-program toggle grid (Granary | Roads | Clinic)
        const progGrid = api.createEl('div', {
          class: 'aeon-r-program-grid',
          role: 'group',
          'aria-label': 'Ordered public services (up to 3 funded from treasury and administration)',
        });
        for (const prog of REGION_PROGRAMS) {
          const rankIdx = c.priorities.indexOf(prog.id);
          const active = rankIdx !== -1;
          const isFunded = rec.funded.includes(prog.id);
          const isDeferred = rec.deferred.includes(prog.id);
          const funding = isFunded ? 'funded' : isDeferred ? 'deferred' : active ? 'queued' : 'off';
          const statusLabel = isFunded ? 'Funded ✓' : isDeferred ? 'Deferred' : active ? 'Queued' : 'Off';

          const btn = api.createEl('button', {
            type: 'button',
            class: 'aeon-d-btn aeon-r-program-btn',
            'data-testid': `program-${prog.id}`,
            'data-funding': funding,
            'aria-pressed': active ? 'true' : 'false',
            title: `${prog.label}: ${prog.role}`,
          });
          btn.append(
            api.createEl('span', {}, active ? `#${rankIdx + 1} ${prog.label}` : prog.label),
            api.createEl('span', { class: 'aeon-r-program-status' }, statusLabel)
          );
          btn.addEventListener('click', () => {
            const next = active
              ? c.priorities.filter((p) => p !== prog.id)
              : [...c.priorities, prog.id];
            submitCivic({ type: 'set-programs', priorities: next }, api);
          });
          progGrid.appendChild(btn);
        }
        policyPanel.appendChild(progGrid);

        // Compact priority order cue + 1-tap Rotate #1 control
        const prioBar = api.createEl('div', { class: 'aeon-r-priority-bar' });
        const taxMeta = REGION_TAX_BANDS.find((b) => b.id === c.tax) || REGION_TAX_BANDS[1];
        const orderStr =
          c.priorities.length > 0
            ? c.priorities.map((p, i) => `#${i + 1} ${capitalize(p)}`).join(' → ')
            : 'No programs active';
        prioBar.appendChild(
          api.createEl(
            'p',
            { class: 'aeon-r-priority-note', 'data-testid': 'policy-priority-note', title: `${orderStr} · ${taxMeta.hint}` },
            `${orderStr} · ${taxMeta.hint}`
          )
        );
        if (c.priorities.length >= 2) {
          const rotBtn = api.createEl(
            'button',
            {
              type: 'button',
              class: 'aeon-d-btn aeon-r-rotate-btn',
              'data-testid': 'rotate-priority-btn',
              'aria-label': 'Rotate #1 funded program priority',
              title: 'Promote next active program to #1',
            },
            'Rotate #1'
          );
          rotBtn.addEventListener('click', () => {
            const next = [...c.priorities.slice(1), c.priorities[0]];
            submitCivic({ type: 'set-programs', priorities: next }, api);
          });
          prioBar.appendChild(rotBtn);
        }
        policyPanel.appendChild(prioBar);
        const tradeReserve=options.describeTradeBudgetReserve?.(c,regionState.base.towns);
        if(tradeReserve)policyPanel.appendChild(api.createEl('p',{
          class:'aeon-d-note','data-testid':'policy-trade-reserve'
        },tradeReserve));
        options.renderFundingForecast?.(policyPanel,c.priorities);
        options.renderTaxForecast?.(policyPanel);

        if (err) {
          policyPanel.appendChild(api.createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
        }
        if (focusControl && activeTaxBtn) activeTaxBtn.focus();
        else restoreInner();
        return;
      }

      // Receipts & Quotes tab (deliberate detail on demand; zero sheet scroll)
      const recStrip = api.createEl('div', { class: 'aeon-r-reconcile-row', 'data-testid': 'policy-reconcile-strip' });
      const netStr = rec.net >= 0 ? `+${rec.net}` : `${rec.net}`;
      recStrip.append(
        api.createEl('span', { class: 'aeon-d-chip' }, `Receipts +${rec.receipts}`),
        api.createEl('span', { class: 'aeon-d-chip' }, `Spent −${rec.spent}`),
        api.createEl('span', { class: 'aeon-d-chip', 'data-tone': rec.net < 0 ? 'warn' : 'ok' }, `Net ${netStr}`),
        api.createEl('span', { class: 'aeon-d-chip' }, `Admin ${rec.administration}`),
        api.createEl('span', { class: 'aeon-d-chip', 'data-testid': 'policy-relief-chip' }, `Relief: ${rec.reliefSummary}`)
      );
      policyPanel.appendChild(recStrip);

      // Show top 2 most notable bounded quotes (highest scarcity index)
      const sortedQuotes = [...c.report.quotes].sort((a, b) => b.index - a.index || a.town - b.town);
      const topQuotes = sortedQuotes.slice(0, 2);
      if (topQuotes.length > 0) {
        const qBox = api.createEl('div', { class: 'aeon-r-quote-strip', 'data-testid': 'policy-top-quotes' });
        qBox.appendChild(api.createEl('span', { style: 'color:var(--aeon-d-muted)' }, 'Top scarcity [25–400]:'));
        for (const q of topQuotes) {
          const town = regionState.base.towns.find((t) => t.id === q.town);
          const pressure = q.index >= 120 ? 'scarce' : q.index <= 85 ? 'surplus' : 'neutral';
          qBox.appendChild(
            api.createEl(
              'span',
              { class: 'aeon-r-quote-item', 'data-pressure': pressure },
              `${town ? town.name : `#${q.town}`} ${STOCK_LABELS[q.good] || q.good} ${q.index} (${q.stock}/${q.reserve})`
            )
          );
        }
        policyPanel.appendChild(qBox);
      } else {
        policyPanel.appendChild(
          api.createEl('p', { class: 'aeon-d-note' }, 'No regional quotes recorded yet. Advance a season after founding towns.')
        );
      }

      const openLedgerBtn = api.createEl(
        'button',
        { type: 'button', class: 'aeon-d-btn', 'data-testid': 'policy-open-ledger-btn' },
        'Full Ledger (Quotes & Routes)'
      );
      openLedgerBtn.addEventListener('click', () => api.setOverlay('ledger', true));
      policyPanel.appendChild(openLedgerBtn);

      if (err) {
        policyPanel.appendChild(api.createEl('p', { class: 'aeon-d-error', role: 'alert', 'data-testid': 'sheet-error' }, err));
      }
      if (focusControl) openLedgerBtn.focus();
      else restoreInner();
    },
    renderLedgerSection(_baseState, api) {
      const c = displayedCivic();
      const rec = reconcileCivicReport(c);
      const sec = api.createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-regional-section' });
      sec.appendChild(api.createEl('h3', { class: 'aeon-d-section-title' }, 'Regional Institutions'));

      const grid = api.createEl('div', { class: 'aeon-d-ledger-grid' });
      const cards = [
        ['Treasury / Tax', `¤${rec.treasury} · ${capitalize(c.tax)}`],
        ['Stability / Admin', `${rec.stability} · ${rec.administration} slots`],
        ['Receipts / Spent', `+${rec.receipts} / −${rec.spent} (Net ${rec.net >= 0 ? '+' : ''}${rec.net})`],
        ['Relief Stock', rec.reliefSummary],
        ['Funded', rec.funded.length > 0 ? rec.funded.map(capitalize).join(', ') : 'None'],
        ['Deferred', rec.deferred.length > 0 ? rec.deferred.map(capitalize).join(', ') : 'None'],
      ];
      for (const [k, v] of cards) {
        const card = api.createEl('div', { class: 'aeon-d-stat-card' });
        card.append(api.createEl('span', {}, k), api.createEl('strong', {}, v));
        grid.appendChild(card);
      }
      sec.appendChild(grid);

      if (c.report.deliveries.length > 0) {
        const dList = api.createEl('ul', { class: 'aeon-d-list', 'data-testid': 'ledger-deliveries-list' });
        for (const d of c.report.deliveries) {
          const sig = formatRouteSignal(d.signal);
          const route = regionState.base.routes.find((r) => r.id === d.route);
          const from = route ? regionState.base.towns.find((t) => t.id === route.from) : null;
          const to = route ? regionState.base.towns.find((t) => t.id === route.to) : null;
          const li = api.createEl('li');
          const btn = api.createEl('button', {
            type: 'button',
            class: 'aeon-d-btn aeon-d-list-btn',
            'data-testid': `ledger-delivery-${d.route}`,
          });
          btn.append(
            api.createEl('span', {}, route ? `${from ? from.name : route.from} → ${to ? to.name : route.to}` : `Route #${d.route}`),
            api.createEl('span', {}, `${d.units}/${d.capacity} · ${sig.label}`)
          );
          btn.addEventListener('click', () => {
            if (route) api.selectRoute(route.id, { openSheet: true, focusControl: true, pan: true });
          });
          li.appendChild(btn);
          dList.appendChild(li);
        }
        sec.appendChild(dList);
      }

      if (c.report.quotes.length > 0) {
        const qNote = api.createEl(
          'p',
          { class: 'aeon-d-note', 'data-testid': 'ledger-quotes-note' },
          `Quotes [25–400, 100 neutral]: ${c.report.quotes
            .slice(0, 8)
            .map((q) => {
              const t = regionState.base.towns.find((x) => x.id === q.town);
              return `${t ? t.name : `#${q.town}`} ${STOCK_LABELS[q.good]} ${q.index} (${q.stock}/${q.reserve})`;
            })
            .join(' · ')}`
        );
        sec.appendChild(qNote);
      }

      const openPolBtn = api.createEl(
        'button',
        { type: 'button', class: 'aeon-d-btn', 'data-testid': 'ledger-open-policy-btn' },
        polityExt ? 'Open Policy & Realms' : 'Open Regional Policy & Services'
      );
      openPolBtn.addEventListener('click', () => api.setOverlay('extension', true));
      sec.appendChild(openPolBtn);

      if (polityExt?.renderLedgerSection) {
        const frag = document.createDocumentFragment();
        const pSec = polityExt.renderLedgerSection(_baseState, api, (tab) => {
          policyTab = tab;
          api.setOverlay('extension', true);
        });
        if (pSec) frag.appendChild(pSec);
        frag.appendChild(sec);
        return frag;
      }
      return sec;
    },
    onKeyDown(e, api) {
      if (polityExt?.onKeyDown && polityExt.onKeyDown(e, api, (tab) => {
        policyTab = tab;
        api.setOverlay('extension', true);
      })) {
        return true;
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (
          api.getActiveOverlay() === 'extension' &&
          policyTab !== 'realms' &&
          policyTab !== 'tech' &&
          policyTab !== 'guide'
        ) {
          api.closeOverlay();
        } else {
          policyTab = 'tax';
          api.setOverlay('extension', true);
        }
        return true;
      }
      return false;
    },
  };

  const baseTeardown = mountDepthShell(root, basePortAdapter, { ...options, extension });

  function teardown() {
    baseTeardown();
  }
  teardown.destroy = teardown;
  teardown.getRegionState = () => regionState;
  teardown.getState = () => regionState;
  teardown.getCamera = () => baseTeardown.getCamera();
  teardown.getUiState = () => ({ ...baseTeardown.getUiState(), policyTab });
  teardown.selectTile = baseTeardown.selectTile;
  teardown.selectRoute = baseTeardown.selectRoute;

  return teardown;
}
