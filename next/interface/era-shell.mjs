// AEON D4 Technology & Eras Shell — Pure Contextual UI over V7 Polity Map
// Strictly presentation-only over EraPort (V8 / aeon-eras-d4.1).
// Zero simulation rules, zero persistence, zero hardcoded uncontracted tech costs.

import { mountPolityShell, POLITY_RULESET, POLITY_VERSION } from './polity-shell.mjs';

export const ERA_VERSION = 8;
export const ERA_RULESET = 'aeon-eras-d4.1';

export const ERA_TECHS = Object.freeze([
  'granaries',
  'surveying',
  'guilds',
  'civil-charter',
  'commons',
  'public-health',
  'paired-casting',
  'freight-scheduling',
  'field-tools',
  'workbench-plans',
]);

export const ERA_LABELS = Object.freeze({
  foundations: 'Foundations',
  regional: 'Regional',
  commonwealth: 'Commonwealth',
  industrial: 'Industrial',
  information: 'Information',
});

export const ACHIEVEMENT_LABELS = Object.freeze({
  stockpile: 'Stockpile',
  'active-haul': 'Active Haul',
  'workshop-practice': 'Workshop Practice',
  'working-claim': 'Working Claim',
  'public-service': 'Public Service',
  agreement: 'Agreement',
});

/**
 * Honest D4 technology metadata aligned with D4-TECHNOLOGY-AND-ERAS.md.
 * The standalone interface only has EraProgress. The campaign may also supply an authoritative rule check.
 */
export const ERA_CATALOG = Object.freeze({
  granaries: Object.freeze({
    id: 'granaries',
    name: 'Granaries',
    tier: 'starter',
    capability: 'Unlocks assigning Granary program (stability relief in food need; does not create food).',
    shortEffect: 'Unlocks Granary program (stability relief; does not create food)',
    techPrereq: null,
    achPrereq: null,
  }),
  surveying: Object.freeze({
    id: 'surveying',
    name: 'Surveying',
    tier: 'starter',
    capability: 'Unlocks player territorial claims (Mark Claim on open frontier tiles).',
    shortEffect: 'Unlocks Mark Claim on frontier tiles',
    techPrereq: null,
    achPrereq: null,
  }),
  guilds: Object.freeze({
    id: 'guilds',
    name: 'Guilds',
    tier: 'regional',
    capability: 'Unlocks assigning Clinic public-service program.',
    shortEffect: 'Unlocks Clinic public-service program',
    techPrereq: Object.freeze({
      mode: 'any',
      items: Object.freeze(['granaries', 'surveying']),
      label: 'Granaries or Surveying',
    }),
    achPrereq: Object.freeze({
      mode: 'any',
      items: Object.freeze(['stockpile', 'active-haul','workshop-practice']),
      label: 'Stockpile or Active Haul',
    }),
  }),
  'civil-charter': Object.freeze({
    id: 'civil-charter',
    name: 'Civil Charter',
    tier: 'regional',
    capability: 'Unlocks High regional tax band.',
    shortEffect: 'Unlocks High regional tax band',
    techPrereq: Object.freeze({
      mode: 'any',
      items: Object.freeze(['granaries', 'surveying']),
      label: 'Granaries or Surveying',
    }),
    achPrereq: Object.freeze({
      mode: 'any',
      items: Object.freeze(['agreement', 'working-claim']),
      label: 'Agreement or Working Claim',
    }),
  }),
  commons: Object.freeze({
    id: 'commons',
    name: 'Commons',
    tier: 'commonwealth',
    capability: 'Advances realm to Commonwealth era (top era milestone).',
    shortEffect: 'Advances realm to Commonwealth era',
    techPrereq: Object.freeze({
      mode: 'all',
      items: Object.freeze(['guilds', 'civil-charter']),
      label: 'Guilds & Civil Charter',
    }),
    achPrereq: Object.freeze({
      mode: 'all',
      items: Object.freeze(['public-service', 'agreement']),
      label: 'Public Service & Agreement',
    }),
  }),
  'workbench-plans': Object.freeze({id:'workbench-plans',name:'Workbench Plans',tier:'commonwealth',capability:'Build a durable workbench in a one-worker Craft town. Each later batch still consumes ore and timber.',shortEffect:'Keep small towns manufacturing',techPrereq:Object.freeze({mode:'all',items:Object.freeze(['commons','paired-casting']),label:'Commons & Paired Casting'}),achPrereq:null}),
  'field-tools': Object.freeze({id:'field-tools',name:'Field Tools',tier:'commonwealth',capability:'Spend one local tool on a Food town for up to two extra food for one normal close.',shortEffect:'One tool for a stronger single harvest',techPrereq:Object.freeze({mode:'all',items:Object.freeze(['granaries','freight-scheduling']),label:'Granaries & Freight Scheduling'}),achPrereq:null}),
  'corridor-charter': Object.freeze({id:'corridor-charter',name:'Corridor Charter',tier:'commonwealth',capability:'Fund Roads and Granary. Refit a suitable idle tools road to move food or construction timber.',shortEffect:'Refit a dormant supply corridor',techPrereq:Object.freeze({mode:'all',items:Object.freeze(['commons','freight-scheduling']),label:'Commons & Freight Scheduling'}),achPrereq:null}),
  'freight-scheduling': Object.freeze({id:'freight-scheduling',name:'Freight Scheduling',tier:'commonwealth',capability:'Choose which of two competing domestic tools roads gets the first share for the next season.',shortEffect:'Prioritize one tools road for one season',techPrereq:Object.freeze({mode:'all',items:Object.freeze(['commons','paired-casting']),label:'Commons & Paired Casting'}),achPrereq:Object.freeze({mode:'all',items:Object.freeze(['active-haul']),label:'Active Haul'})}),
  'paired-casting': Object.freeze({id:'paired-casting',name:'Paired Casting',tier:'commonwealth',capability:'Choose one Craft town for two tools from one ore, three timber and two workers.',shortEffect:'Unlocks an ore-saving batch at a staffed Craft town',techPrereq:Object.freeze({mode:'all',items:Object.freeze(['commons','guilds']),label:'Commons & Guilds'}),achPrereq:null}),
  'public-health': Object.freeze({
    id: 'public-health', name: 'Public Health', tier: 'commonwealth',
    capability: 'If Clinic was funded and stays prioritized, give one fed, uncrowded town below 60 health four extra recovery points.',
    shortEffect: 'A funded Clinic can help one eligible recovering town',
    techPrereq: Object.freeze({mode:'all',items:Object.freeze(['commons']),label:'Commons'}),
    achPrereq: Object.freeze({mode:'all',items:Object.freeze(['public-service']),label:'Public Service'}),
  }),
});

function formatEraName(era) {
  return ERA_LABELS[era] || (era ? era.charAt(0).toUpperCase() + era.slice(1) : 'Foundations');
}

function getTechName(tech) {
  return ERA_CATALOG[tech] ? ERA_CATALOG[tech].name : String(tech);
}

function getAchievementName(ach) {
  return ACHIEVEMENT_LABELS[ach] || String(ach);
}

/**
 * Pure read-only evidence evaluator for a single technology.
 * Green (met: true) and Red (met: false) are asserted ONLY from observed EraProgress evidence.
 * Without an authoritative rule check, knowledge remains an estimate.
 */
export function evaluateTechEvidence(eraState, tech, quoteResearch) {
  const meta = ERA_CATALOG[tech];
  if (!meta) {
    return {
      tech,
      name: String(tech),
      tier: 'starter',
      capability: 'Unknown technology.',
      shortEffect: 'Unknown technology',
      status: 'blocked',
      statusLabel: '✕ Unknown',
      blockers: [{ id: 'unknown', label: 'Unknown tech', met: false, symbol: '✕', kind: 'status' }],
    };
  }

  const p = eraState.progress;
  const knownTechs = Array.isArray(p.technologies) ? p.technologies : [];
  const knownAchs = Array.isArray(p.achievements) ? p.achievements : [];

  if (knownTechs.includes(tech)) {
    return {
      tech,
      name: meta.name,
      tier: meta.tier,
      capability: meta.capability,
      shortEffect: meta.shortEffect,
      status: 'researched',
      statusLabel: '✓ Researched',
      blockers: [{ id: 'researched', label: 'Researched', met: true, symbol: '✓', kind: 'status' }],
    };
  }

  const blockers = [];
  let hasMissingPrereq = false;

  if (meta.techPrereq) {
    if (meta.techPrereq.mode === 'any') {
      const hit = meta.techPrereq.items.find((id) => knownTechs.includes(id));
      const met = Boolean(hit);
      if (!met) hasMissingPrereq = true;
      blockers.push({
        id: `tech-any-${tech}`,
        label: met ? getTechName(hit) : `Need ${meta.techPrereq.label}`,
        met,
        symbol: met ? '✓' : '✕',
        kind: 'tech',
      });
    } else {
      for (const reqId of meta.techPrereq.items) {
        const met = knownTechs.includes(reqId);
        if (!met) hasMissingPrereq = true;
        blockers.push({
          id: `tech-${reqId}`,
          label: met ? getTechName(reqId) : `Need ${getTechName(reqId)}`,
          met,
          symbol: met ? '✓' : '✕',
          kind: 'tech',
        });
      }
    }
  } else {
    blockers.push({
      id: `starter-${tech}`,
      label: 'Starter choice',
      met: true,
      symbol: '✓',
      kind: 'tech',
    });
  }

  const quote=quoteResearch?.(eraState,tech);
  if (meta.achPrereq) {
    if (meta.achPrereq.mode === 'any') {
      const hit = meta.achPrereq.items.find((id) => knownAchs.includes(id));
      const met = Boolean(hit);
      if (!met) hasMissingPrereq = true;
      blockers.push({
        id: `ach-any-${tech}`,
        label: met ? getAchievementName(hit) : `Need ${meta.achPrereq.label}${tech==='guilds'&&quote?.workshopPractice?' or three tools made in a fully fed season':''}`,
        met,
        symbol: met ? '✓' : '✕',
        kind: 'achievement',
      });
    } else {
      for (const achId of meta.achPrereq.items) {
        const met = knownAchs.includes(achId);
        if (!met) hasMissingPrereq = true;
        blockers.push({
          id: `ach-${achId}`,
          label: met ? getAchievementName(achId) : `Need ${getAchievementName(achId)}`,
          met,
          symbol: met ? '✓' : '✕',
          kind: 'achievement',
        });
      }
    }
  }

  const exact=quote&&Number.isSafeInteger(quote.cost)&&quote.cost>0&&typeof quote.ready==='boolean';
  const funded=exact&&p.knowledge>=quote.cost;
  blockers.push({
    id: 'knowledge-pool',
    label: exact
      ? `Costs ${quote.cost} knowledge · ${p.knowledge} available${funded?'':` · ${quote.cost-p.knowledge} more needed`}`
      : `Est. K${p.knowledge} pool (rules check)`,
    met: exact?funded:'forecast',
    symbol: exact?(funded?'✓':'✕'):'◌',
    kind: 'knowledge',
  });
  const status=exact?(quote.ready?'ready':'blocked'):(hasMissingPrereq?'blocked':'forecast-eligible');
  if(exact&&!quote.ready&&!hasMissingPrereq&&funded&&quote.reason)
    blockers.push({id:'research-rule',label:quote.reason,met:false,symbol:'✕',kind:'status'});

  return {
    tech,
    name: meta.name,
    tier: meta.tier,
    capability: meta.capability,
    shortEffect: meta.shortEffect,
    status,
    statusLabel: status==='ready'?'✓ Ready':status==='blocked'?'✕ Blocked':'◌ Est. Eligible',
    blockers,
  };
}

/**
 * Pure read-only evaluator of the 4 minimum objective conditions strictly from observed EraState.
 * Green (✓) only when observed state confirms the condition; Red (✕) otherwise.
 */
export function evaluateObjectiveBlockers(eraState) {
  const p = eraState.progress;
  const world = eraState.world;
  const playerRealm = world.realms.find((r) => r.id === 1) || world.realms[0];
  const base = playerRealm.state.base;
  const eraMet = ['commonwealth','industrial','information'].includes(p.era);
  const routeMet=base.routes.some(r=>r.lastShipped>0);
  const townCount=base.towns.filter(t=>t.youth+t.adults+t.elders>0).length;
  const townsMet = townCount >= 2;

  const playerRels = (world.relations || []).filter((r) => r.a === 1 || r.b === 1);
  const hasActivePact = playerRels.some((r) => r.stance === 'truce');
  const hasNoRivalry = playerRels.every((r) => r.stance !== 'rivalry');
  const relationMet = hasActivePact || hasNoRivalry;

  return {
    achieved: p.objective === 'achieved',
    items: [
      {
        id: 'obj-era',
        label: eraMet ? formatEraName(p.era) : `Era: ${formatEraName(p.era)}`,
        met: eraMet,
        symbol: eraMet ? '✓' : '✕',
      },
      {
        id: 'obj-route',
        label: routeMet ? 'Active haul' : 'Need haul',
        met: routeMet,
        symbol: routeMet ? '✓' : '✕',
      },
      {
        id: 'obj-towns',
        label: townsMet ? `${townCount} towns` : `${townCount}/2 towns`,
        met: townsMet,
        symbol: townsMet ? '✓' : '✕',
      },
      {
        id: 'obj-relation',
        label: hasActivePact ? 'Active pact' : hasNoRivalry ? 'Non-rivalry' : 'Rivalry active',
        met: relationMet,
        symbol: relationMet ? '✓' : '✕',
      },
    ],
  };
}

/**
 * Composes an actionable 1-tap summary chip on top of the D3 polity/regional summary.
 * Urgent danger alerts (food shortage, rivalry) always take precedence; otherwise
 * surfaces achieved objective or a forecast-eligible research opening without false certainty.
 */
export function buildEraActionableSummary(eraState, baseSummary, techChoices=ERA_TECHS.filter(t=>t!=='public-health'), quoteResearch) {
  const p = eraState.progress;

  // Keep urgent danger warnings (food/rivalry) at top priority
  if (baseSummary && baseSummary.tone === 'danger') {
    return baseSummary;
  }

  if(p.era==='information'&&p.objective==='achieved'){
    return {tone:'ok',label:'✓ Information era reached',
      detail:'Review your campaign score and Information decisions.',action:{kind:'guide'}};
  }
  if (p.objective === 'achieved') {
    return {
      tone: 'ok',
      label: p.era==='industrial'?'✓ Industrial era reached':'✓ Commonwealth achieved',
      detail: p.era==='industrial'?'Industrial Logistics is active. Review research and milestones.':'Commonwealth objective achieved. Tap to review eras, technologies, and milestones.',
      action: { kind: 'policy', tab: 'tech' },
    };
  }

  // Surface a concise, honestly labeled research forecast when pool > 0 and no urgent danger/expiry warning
  const isTruceExpired = Boolean(baseSummary && /expired/i.test(baseSummary.label || ''));
  const calmOrOpening =
    !baseSummary ||
    baseSummary.tone === 'ok' ||
    baseSummary.tone === 'info' ||
    (p.technologies.length === 0 && !isTruceExpired);
  if (p.knowledge > 0 && calmOrOpening) {
    const candidate = techChoices.map((t) => evaluateTechEvidence(eraState, t, quoteResearch)).find(
      (ev) => ev.status === 'forecast-eligible' || ev.status === 'ready'
    );
    if (candidate) {
      return {
        tone: 'info',
        label: candidate.status==='ready'?`Tech: ${candidate.name} ready`:`Tech: ${candidate.name} (Est. K${p.knowledge})`,
        detail: candidate.status==='ready'?candidate.blockers.find(b=>b.kind==='knowledge').label:`${candidate.name} prerequisites met (${candidate.shortEffect}). Knowledge K${p.knowledge} — rules verify exact spend on submit.`,
        action: { kind: 'policy', tab: 'tech' },
      };
    }
  }

  return baseSummary;
}

/**
 * Mount the AEON D4 Technology & Eras map-first shell over an EraPort (V8).
 * Returns a callable teardown function `() => void` with inspection helpers.
 */
export function mountEraShell(root, port, options = {}) {
  if (!root || typeof root.appendChild !== 'function') {
    throw new Error('mountEraShell requires a valid DOM root element.');
  }
  if (
    !port ||
    typeof port.snapshot !== 'function' ||
    typeof port.submit !== 'function' ||
    typeof port.subscribe !== 'function'
  ) {
    throw new Error('mountEraShell requires a valid EraPort (snapshot, submit, subscribe).');
  }

  let eraState = port.snapshot();
  if (
    !eraState ||
    eraState.version !== ERA_VERSION ||
    eraState.ruleset !== ERA_RULESET ||
    !eraState.world ||
    eraState.world.version !== POLITY_VERSION ||
    eraState.world.ruleset !== POLITY_RULESET ||
    !eraState.progress ||
    typeof eraState.progress.knowledge !== 'number' ||
    !Array.isArray(eraState.progress.technologies) ||
    !Array.isArray(eraState.progress.achievements)
  ) {
    throw new Error(
      `mountEraShell requires an EraState (version === ${ERA_VERSION}, ruleset === '${ERA_RULESET}', world version ${POLITY_VERSION}, valid progress).`
    );
  }

  const techChoices=options.enablePublicHealth?ERA_TECHS:ERA_TECHS.filter(t=>t!=='public-health');
  let selectedTech =
    (options.quoteResearch&&techChoices.find(t=>evaluateTechEvidence(eraState,t,options.quoteResearch).status==='ready')) ||
    techChoices.find(t=>!eraState.progress.technologies.includes(t)) || techChoices[0];
  let focusRefusalPending = false;
  let knowledgePill = null;
  let knowledgeVal = null;
  let eraBadgeEl = null;

  // Adapt EraPort (V8) -> PolityPort (V7)
  const polityPortAdapter = {
    snapshot: () => eraState.world,
    submit(command) {
      const res = port.submit(command);
      if (res && res.ok) {
        eraState = res.state;
        return { ok: true, state: eraState.world };
      }
      return res;
    },
    subscribe(observer) {
      return port.subscribe((nextEraState) => {
        if (!nextEraState || !nextEraState.world) return;
        eraState = nextEraState;
        observer(eraState.world);
      });
    },
  };

  function submitResearch(tech, api) {
    const res = port.submit({ type: 'research', tech });
    if (!res || !res.ok) {
      const msg = (res && res.reason) || `Research ${getTechName(tech)} refused.`;
      focusRefusalPending = true;
      api.setInlineError(msg);
      api.announce(msg, true);
      api.syncAll();
      const errNode = root.querySelector('[data-testid="sheet-error"]');
      if (errNode && typeof errNode.focus === 'function') {
        errNode.focus();
      }
      focusRefusalPending = false;
      return res;
    }
    eraState = res.state;
    focusRefusalPending = false;
    api.clearInlineError();
    const meta = ERA_CATALOG[tech];
    api.showToast(
      `Researched ${meta ? meta.name : tech}: ${meta ? meta.shortEffect : 'capability unlocked'}.`,
      'ok'
    );
    api.syncAll();
    return res;
  }

  const guideExt = options.guideExtension || null;

  const eraExtension = {
    shellClass: guideExt?.shellClass ? `aeon-e-shell ${guideExt.shellClass}` : 'aeon-e-shell',
    dockAriaLabel: guideExt?.dockAriaLabel || 'Open regional policy, realms diplomacy, and technology eras',
    dockTitle: guideExt?.dockTitle || 'Policy, Realms & Tech (P / D / T)',
    previewNoteText(label) {
      if (guideExt?.previewNoteText) return guideExt.previewNoteText(label);
      return `${label}: local deterministic fake EraPort (V8 / ${ERA_RULESET}) for interface development only (not real eraEngine or eraRules).`;
    },
    mountHudExtras(hudLeft, _hudRight, api) {
      knowledgePill = api.createEl('span', {
        class: 'aeon-e-hud-pill',
        'data-testid': 'hud-knowledge',
        'data-objective': 'ongoing',
      });
      knowledgeVal = api.createEl('strong', {}, 'K0');
      eraBadgeEl = api.createEl('span', { class: 'aeon-e-hud-era', 'data-testid': 'hud-era' }, '· Foundations');
      knowledgePill.append(knowledgeVal, eraBadgeEl);
      hudLeft.appendChild(knowledgePill);
    },
    mountFloatingExtras: guideExt?.mountFloatingExtras,
    renderGuideSheet: guideExt?.renderGuideSheet,
    syncHud(_baseState, api) {
      const p = eraState.progress;
      const eraName = formatEraName(p.era);
      if (knowledgeVal && knowledgePill) {
        knowledgeVal.textContent = p.objective === 'achieved' ? `★ K${p.knowledge}` : `K${p.knowledge}`;
        knowledgePill.setAttribute('data-objective', p.objective);
        knowledgePill.setAttribute(
          'aria-label',
          `Knowledge pool: ${p.knowledge}, ${eraName} era, ${p.technologies.length} of ${techChoices.length+1} technologies${
            p.objective === 'achieved' ? ', Commonwealth objective achieved' : ''
          }`
        );
        knowledgePill.setAttribute(
          'title',
          `Knowledge pool K${p.knowledge} · ${eraName} era · ${p.technologies.length}/${techChoices.length+1} techs`
        );
      }
      if (eraBadgeEl) {
        eraBadgeEl.textContent = `· ${eraName}`;
      }
      if (guideExt?.syncHud) guideExt.syncHud(eraState, api);
    },
    getSheetHeaderMeta(policyTab) {
      if (policyTab !== 'tech') return null;
      const p = eraState.progress;
      const eraName = formatEraName(p.era);
      const objTag = p.objective === 'achieved' ? '✓ Achieved' : 'Ongoing';
      return {
        title: `Tech & Era · ${eraName}`,
        sub: `K${p.knowledge} · ${p.technologies.length}/${techChoices.length} Techs · ${p.achievements.length} Milestones · ${objTag}`,
      };
    },
    summarizeAdvance(_baseState, baseToast) {
      const p = eraState.progress;
      const suffix = p.objective === 'achieved' ? ` · ★ ${formatEraName(p.era)}` : ` · K${p.knowledge}`;
      return {
        text: `${baseToast.text}${suffix}`,
        tone: p.objective === 'achieved' && baseToast.tone === 'ok' ? 'ok' : baseToast.tone,
      };
    },
    buildSummary(_polityState, basePolitySummary) {
      const eraSummary = buildEraActionableSummary(eraState, basePolitySummary,techChoices,options.quoteResearch);
      return guideExt?.buildSummary ? guideExt.buildSummary(eraState, eraSummary) : eraSummary;
    },
    renderTechTab(sheetEl, api, focusControl, restoreInner) {
      if (!techChoices.includes(selectedTech)) {
        selectedTech = techChoices[0];
      }
      const ev = evaluateTechEvidence(eraState, selectedTech, options.quoteResearch);
      const obj = evaluateObjectiveBlockers(eraState);
      const err = api.getInlineError();

      // Row 1: Single compact tech selector + authoritative Research submit (44px min targets)
      const techRow = api.createEl('div', { class: 'aeon-e-tech-row' });
      const selectEl = api.createEl('select', {
        class: 'aeon-d-select aeon-e-tech-select',
        'data-testid': 'era-tech-select',
        'aria-label': 'Select technology to inspect or research',
      });
      for (const techId of techChoices) {
        const itemEv = evaluateTechEvidence(eraState, techId, options.quoteResearch);
        const prefix = ['researched','ready'].includes(itemEv.status) ? '✓' : itemEv.status === 'blocked' ? '✕' : '◌';
        const suffix = itemEv.status === 'researched' ? 'Done' : itemEv.status === 'ready' ? 'Ready' : itemEv.status === 'blocked' ? 'Blocked' : 'Est.';
        const opt = api.createEl(
          'option',
          { value: techId },
          `${prefix} ${itemEv.name} (${suffix})`
        );
        if (techId === selectedTech) opt.selected = true;
        selectEl.appendChild(opt);
      }
      selectEl.addEventListener('change', () => {
        selectedTech = selectEl.value;
        focusRefusalPending = false;
        api.clearInlineError();
        api.setOverlay('extension', false);
      });

      const isDone = ev.status === 'researched';
      const researchBtn = api.createEl(
        'button',
        {
          type: 'button',
          class: isDone ? 'aeon-d-btn aeon-e-research-btn' : 'aeon-d-btn aeon-d-btn-primary aeon-e-research-btn',
          'data-testid': 'research-tech-btn',
          'data-status': ev.status,
          ...(isDone ? { disabled: 'disabled', 'aria-disabled': 'true' } : {}),
        },
        isDone ? '✓ Done' : 'Research'
      );
      if (err) {
        researchBtn.setAttribute('aria-describedby', 'aeon-e-sheet-error');
      }
      researchBtn.addEventListener('click', () => {
        submitResearch(selectedTech, api);
      });
      techRow.append(selectEl, researchBtn);
      sheetEl.appendChild(techRow);

      // Row 2: Honest capability outcome + strictly evidence-based Green/Red/Forecast blockers
      const card = api.createEl('div', { class: 'aeon-e-card', 'data-testid': 'era-tech-card' });
      const effP = api.createEl('p', { class: 'aeon-e-effect', 'data-testid': 'era-tech-effect' });
      effP.append(api.createEl('strong', {}, `${ev.name}: `), document.createTextNode(ev.capability));
      card.appendChild(effP);
      const opportunity = !isDone ? options.describeResearchOpportunity?.(eraState, selectedTech) : null;
      if (opportunity) card.appendChild(api.createEl('p', {
        class: 'aeon-d-note', 'data-testid': 'era-tech-opportunity',
      }, opportunity));

      const blockersRow = api.createEl('div', {
        class: 'aeon-e-blockers',
        'data-testid': 'era-tech-blockers',
        'aria-label': `Evidence and prerequisites for ${ev.name}`,
      });
      for (const b of ev.blockers) {
        blockersRow.appendChild(
          api.createEl(
            'span',
            {
              class: 'aeon-e-blocker',
              'data-met': String(b.met),
              'data-kind': b.kind,
              'data-testid': `blocker-${b.id}`,
            },
            `${b.symbol} ${b.label}`
          )
        );
      }
      card.appendChild(blockersRow);
      sheetEl.appendChild(card);

      // Row 3: Compact 4-item objective progress strip (pure observed world state)
      const objStrip = api.createEl('div', {
        class: 'aeon-e-obj-strip',
        'data-testid': 'era-objective-strip',
        'aria-label': 'Commonwealth objective evidence',
      });
      objStrip.appendChild(
        api.createEl(
          'span',
          {
            class: 'aeon-e-obj-label',
            'data-achieved': obj.achieved ? 'true' : 'false',
            'data-testid': 'era-objective-status',
          },
          obj.achieved ? '✓ Objective Met:' : 'Objective:'
        )
      );
      for (const item of obj.items) {
        objStrip.appendChild(
          api.createEl(
            'span',
            {
              class: 'aeon-e-blocker',
              'data-met': String(item.met),
              'data-testid': item.id,
            },
            `${item.symbol} ${item.label}`
          )
        );
      }
      sheetEl.appendChild(objStrip);

      // Row 4: Authoritative refusal alert with accessible focus
      let errEl = null;
      if (err) {
        errEl = api.createEl(
          'p',
          {
            id: 'aeon-e-sheet-error',
            class: 'aeon-d-error aeon-e-error-focus',
            role: 'alert',
            tabindex: '-1',
            'data-testid': 'sheet-error',
          },
          err
        );
        sheetEl.appendChild(errEl);
      }

      if (errEl && focusRefusalPending) {
        focusRefusalPending = false;
        errEl.focus();
      } else if (focusControl) {
        selectEl.focus();
      } else if (typeof restoreInner === 'function') {
        restoreInner();
      }
    },
    renderLedgerSection(_baseState, api, openPolicyTab) {
      const p = eraState.progress;
      const obj = evaluateObjectiveBlockers(eraState);
      const sec = api.createEl('section', { class: 'aeon-d-section', 'data-testid': 'ledger-era-section' });
      sec.appendChild(
        api.createEl(
          'h3',
          { class: 'aeon-d-section-title' },
          `Technology & Era · ${formatEraName(p.era)} (${p.technologies.length}/${techChoices.length})`
        )
      );

      const grid = api.createEl('div', { class: 'aeon-d-ledger-grid' });
      const cards = [
        ['Era / Goal', `${formatEraName(p.era)} · ${obj.achieved ? '✓ Achieved' : 'Ongoing'}`],
        ['Knowledge Pool', `K${p.knowledge} (rules verify spend)`],
        [
          'Researched',
          p.technologies.length > 0 ? p.technologies.map(getTechName).join(', ') : 'None yet',
        ],
        [
          'Milestones',
          p.achievements.length > 0 ? p.achievements.map(getAchievementName).join(', ') : 'None observed',
        ],
      ];
      for (const [k, v] of cards) {
        const card = api.createEl('div', { class: 'aeon-d-stat-card' });
        card.append(api.createEl('span', {}, k), api.createEl('strong', {}, v));
        grid.appendChild(card);
      }
      sec.appendChild(grid);

      const openTechBtn = api.createEl(
        'button',
        { type: 'button', class: 'aeon-d-btn', 'data-testid': 'ledger-open-tech-btn' },
        'Open Technology & Era Panel'
      );
      openTechBtn.addEventListener('click', () => openPolicyTab('tech'));
      sec.appendChild(openTechBtn);

      if (guideExt?.renderLedgerSection) {
        const frag = document.createDocumentFragment();
        const gSec = guideExt.renderLedgerSection(eraState, api, openPolicyTab);
        if (gSec) frag.appendChild(gSec);
        frag.appendChild(sec);
        return frag;
      }

      return sec;
    },
    onKeyDown(e, api, openPolicyTab) {
      if (guideExt?.onKeyDown && guideExt.onKeyDown(e, api, openPolicyTab)) {
        return true;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        openPolicyTab('tech');
        return true;
      }
      return false;
    },
  };

  const polityTeardown = mountPolityShell(root, polityPortAdapter, { ...options, eraExtension });

  function teardown() {
    polityTeardown();
  }
  teardown.destroy = teardown;
  teardown.getEraState = () => eraState;
  teardown.getState = () => eraState;
  teardown.getCamera = () => polityTeardown.getCamera();
  teardown.getUiState = () => ({ ...polityTeardown.getUiState(), selectedTech });
  teardown.selectTile = polityTeardown.selectTile;
  teardown.selectRoute = polityTeardown.selectRoute;

  return teardown;
}
