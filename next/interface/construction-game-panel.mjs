// Construction timber control for the private Game build. It lives in the open town sheet, beside the ordinary focus
// buttons, for an own town only, and identifies the town by its engine id (data-construction-town), never by name.
// The order is one explicit, current-season timber order. It settles on the ordinary Advance; the ordinary Build Housing
// control spends the stock. The panel only reads the live port and shows what the engine recorded.
const SHEET = '[data-testid="town-sheet-title"]';
const FOCUS_GROUP = '[role="group"][aria-label^="Labor focus"]';
const AMOUNT = 3;

// Use the actual post-market opening for the next close, not the pre-trade domestic report.
export function constructionTreasury(state, turn) {
  if (!Number.isSafeInteger(turn) || state?.world?.era?.world?.turn !== turn || state?.audit?.turn !== turn) return undefined;
  const closing = state.audit.accounts.find(r => r.realm === 1)?.closing;
  return Number.isSafeInteger(closing) && closing >= 0 ? closing : undefined;
}

export function createConstructionGamePanel({document, order, cancel, isSaved}) {
  let current = null;
  let running = false;
  let observer = null;

  function ownTowns(state) {
    const realm = state?.world?.era?.world?.realms?.find(r => r.id === 1);
    return realm ? realm.state.base.towns : [];
  }
  // Actual timber lots received by this town last close. A general market delivery is not proof of a specific order.
  function postedFor(state, town) {
    return (state?.audit?.lots ?? []).filter(lot => lot.offer?.to?.realm === 1 && lot.offer?.to?.town === town && lot.offer?.good === 'wood');
  }
  function detach() { document.querySelectorAll('[data-construction-action]').forEach(node => node.remove()); }
  function refresh() {
    const title = document.querySelector(SHEET);
    const group = document.querySelector(FOCUS_GROUP);
    const townId = Number(title?.dataset.constructionTown);
    const state = current ? current.snapshot() : null;
    const town = state && Number.isSafeInteger(townId) ? ownTowns(state).find(t => t.id === townId) : undefined;
    if (!town || !group) { detach(); return; }
    let block = group.parentElement?.querySelector('[data-construction-action]');
    if (!block) {
      block = document.createElement('section');
      block.dataset.constructionAction = 'true';
      block.setAttribute('aria-label', 'Construction timber for this town');
      block.style.cssText = 'display:grid;gap:.35rem;margin:.4rem 0;min-width:0;max-width:100%';
      const heading = document.createElement('p');
      heading.dataset.testid = 'construction-heading';
      heading.style.cssText = 'margin:0;font-size:.85rem;font-weight:600';
      heading.textContent = 'Construction timber (private)';
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = 'construction-order-btn';
      button.className = 'aeon-d-btn';
      const status = document.createElement('p');
      status.dataset.testid = 'construction-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.style.cssText = 'margin:0;font-size:.85rem';
      const posted = document.createElement('p');
      posted.dataset.testid = 'construction-posted';
      posted.style.cssText = 'margin:0;font-size:.85rem';
      block.append(heading, button, status, posted);
      group.insertAdjacentElement('afterend', block);
      button.addEventListener('click', async () => {
        const title = document.querySelector(SHEET);
        const group = document.querySelector(FOCUS_GROUP);
        const selected = Number(title?.dataset.constructionTown);
        if (running || button.disabled || !block.isConnected || selected !== Number(block.dataset.town) ||
            group?.parentElement?.querySelector('[data-construction-action]') !== block ||
            !ownTowns(current?.snapshot()).some(t => t.id === selected)) return;
        const pending = current?.constructionOrder?.() ?? null;
        running = true;
        button.disabled = true;
        try {
          if (pending && pending.town === Number(block.dataset.town)) await cancel(pending.id);
          else await order(selected);
        } finally { running = false; refresh(); }
      });
    }
    block.dataset.town = String(town.id);
    const pending = current.constructionOrder?.() ?? null;
    const pendingHere = pending && pending.town === town.id ? pending : null;
    const timber = town.stocks.timber;
    const shortage = Math.max(0, AMOUNT - timber);
    const lots = postedFor(state, town.id);
    const last = lots.at(-1);
    const button = block.querySelector('[data-testid="construction-order-btn"]');
    const status = block.querySelector('[data-testid="construction-status"]');
    const posted = block.querySelector('[data-testid="construction-posted"]');
    let label, reason;
    if (pendingHere) {
      label = 'Cancel order ' + pendingHere.id;
      reason = 'Pending: top up this town to ' + pendingHere.amount + ' timber this season. Advance attempts the order; cancel costs nothing.';
    } else {
      label = shortage === 0 ? 'No timber order needed' : shortage < AMOUNT ? 'Top up ' + shortage + ' timber for housing' : 'Order ' + AMOUNT + ' timber for housing';
      if (state.world.era.progress.era !== 'commonwealth') reason = 'Unavailable until Commonwealth (Commons and Guilds).';
      else if (pending) reason = 'Another order is pending for another town. Cancel it first.';
      else if (!isSaved()) reason = 'Save the game first, so the order starts from the saved state.';
      else if (shortage === 0) reason = 'This town has enough timber to build housing. No order is needed.';
      else reason = 'Ready: ' + shortage + ' more timber needed. Order a top-up this season; delivery is not guaranteed.';
    }
    const wantedDisabled = running || !isSaved() || (!pendingHere && reason !== null && !reason.startsWith('Ready'));
    const wantedText = running ? 'Working…' : pendingHere && !isSaved() ? 'Save before cancelling this order.' : reason;
    const wantedPosted = last
      ? 'Last timber delivery: ' + last.units + ' timber for ' + last.cost + ' credits.'
      : 'No timber delivered to this town last close.';
    // Write only real changes; the observer watches this subtree.
    if (button.textContent !== label) button.textContent = label;
    if (button.disabled !== wantedDisabled) button.disabled = wantedDisabled;
    if (status.textContent !== wantedText) status.textContent = wantedText;
    if (posted.textContent !== wantedPosted) posted.textContent = wantedPosted;
  }
  return Object.freeze({
    bind(port) {
      current = port || null;
      if (!observer && typeof MutationObserver === 'function') {
        observer = new MutationObserver(() => refresh());
        observer.observe(document.body, {childList: true, subtree: true});
      }
      refresh();
    },
  });
}
