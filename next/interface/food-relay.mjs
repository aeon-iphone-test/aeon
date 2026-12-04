// Private opt-in food relay panel (mode ?mode=food-relay only). Pure model, mode-tagged backup codec, and a DOM panel.
// The panel only submits the relay's own commands (relay-food-road, cancel-food-relay). It never creates food, freight or
// timber, never recreates a route, and never promises a quantity: the engine decides the season's order and amounts.
import {DIPLOMACY_CHRONICLE_MAGIC} from '../engine/campaign-chronicle.mjs';

export const FOOD_RELAY_BACKUP_TAG = 'AEON-FOOD-RELAY-BACKUP-V14\n';
export const FOOD_RELAY_NOTE = 'One season only. Priority changes the order in which this road is served. It does not create food, transport or timber, and it does not guarantee a quantity.';

// A mode-tagged backup: a standard save or an ordinary chronicle checkpoint is refused, so the tag is the only way in.
export function encodeFoodRelayBackup(bytes) {
  if (typeof bytes !== 'string' || !bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC)) throw new Error('Only a food relay save can be exported.');
  return FOOD_RELAY_BACKUP_TAG + bytes;
}
export function decodeFoodRelayBackup(text) {
  if (typeof text !== 'string' || !text.startsWith(FOOD_RELAY_BACKUP_TAG)) throw new Error('This is not a food relay backup. No save was changed.');
  const bytes = text.slice(FOOD_RELAY_BACKUP_TAG.length);
  if (!bytes.startsWith(DIPLOMACY_CHRONICLE_MAGIC)) throw new Error('This food relay backup is damaged. No save was changed.');
  return bytes;
}

// Read-only model from the engine snapshot. Every candidate is a food road of realm 1 with its donor and destination.
export function foodRelayModel(snapshot) {
  const base = snapshot.world.era.world.realms[0].state.base;
  const towns = new Map(base.towns.map(t => [t.id, t]));
  const name = id => towns.get(id)?.name ?? 'Town ' + id;
  const pending = snapshot.chronicle?.foodRelay ?? null;
  const food = base.routes.filter(r => r.good === 'food');
  const candidates = food.map(r => {
    const rivals = food.filter(o => o.id !== r.id && o.from === r.from);
    let status, reason;
    if (pending && pending.route === r.id) { status = 'committed'; reason = 'Priority committed for this season only.'; }
    else if (rivals.length === 0) { status = 'unavailable'; reason = 'No other food road leaves ' + name(r.from) + ', so there is nothing to put ahead of.'; }
    else if (pending) { status = 'blocked'; reason = 'Another priority is committed for this season. Cancel it first.'; }
    else { status = 'available'; reason = 'Competes with ' + rivals.map(o => name(o.to)).join(', ') + ' for ' + name(r.from) + ' surplus.'; }
    return Object.freeze({
      route: r.id,
      donor: Object.freeze({id: r.from, name: name(r.from), food: towns.get(r.from)?.stocks.food ?? 0}),
      destination: Object.freeze({id: r.to, name: name(r.to), food: towns.get(r.to)?.stocks.food ?? 0}),
      capacity: r.capacity,
      competitors: Object.freeze(rivals.map(o => Object.freeze({route: o.id, destination: name(o.to)}))),
      status,
      reason,
    });
  });
  return Object.freeze({
    season: snapshot.world.era.world.turn,
    pending: pending ? Object.freeze({route: pending.route, donor: name(pending.from), destination: name(pending.to)}) : null,
    candidates: Object.freeze(candidates),
    note: FOOD_RELAY_NOTE,
  });
}

// DOM panel. Native buttons; keep focus within the current control on local panel updates.
export function mountFoodRelayPanel(root, {prioritize, cancel}) {
  const section = document.createElement('section');
  section.dataset.testid = 'food-relay-panel';
  section.setAttribute('aria-labelledby', 'food-relay-heading');
  const heading = document.createElement('h3');
  heading.id = 'food-relay-heading';
  heading.textContent = 'Food relay (private mode)';
  const note = document.createElement('p');
  note.textContent = FOOD_RELAY_NOTE;
  const status = document.createElement('p');
  status.dataset.testid = 'food-relay-status';
  status.tabIndex = -1;
  const list = document.createElement('ul');
  list.dataset.testid = 'food-relay-candidates';
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.dataset.testid = 'food-relay-cancel';
  cancelButton.textContent = 'Cancel priority';
  cancelButton.addEventListener('click', () => cancel());
  const notice = document.createElement('p');
  notice.dataset.testid = 'food-relay-notice';
  notice.setAttribute('aria-live', 'polite');
  section.append(heading, note, status, list, cancelButton, notice);
  root.append(section);

  let priorRoute = null;
  function render(model, message = '') {
    const active = document.activeElement;
    const routeControl = list.contains(active) && active?.dataset?.testid?.startsWith('food-relay-priority-')
      ? active.dataset.testid : null;
    const cancelling = active === cancelButton;
    const desired = routeControl ?? (cancelling && priorRoute !== null ? 'food-relay-priority-' + priorRoute : null);
    priorRoute = model.pending?.route ?? null;
    let nextControl = null;
    status.textContent = model.pending
      ? 'Priority committed for season ' + model.season + ': road to ' + model.pending.destination + ' from ' + model.pending.donor + '.'
      : 'No priority committed for season ' + model.season + '.';
    cancelButton.disabled = !model.pending;
    list.replaceChildren();
    for (const c of model.candidates) {
      const item = document.createElement('li');
      item.dataset.testid = 'food-relay-candidate-' + c.route;
      item.dataset.status = c.status;
      const text = document.createElement('span');
      text.textContent = c.donor.name + ' to ' + c.destination.name + ' (capacity ' + c.capacity + '). ' + c.reason;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = 'food-relay-priority-' + c.route;
      button.textContent = c.status === 'committed' ? 'Committed' : 'Put ahead this season';
      button.disabled = c.status !== 'available';
      if (!button.disabled && button.dataset.testid === desired) nextControl = button;
      button.addEventListener('click', () => prioritize(c.route));
      item.append(text, button);
      list.append(item);
    }
    notice.textContent = message;
    if (routeControl || (cancelling && cancelButton.disabled)) {
      (nextControl ?? (cancelButton.disabled ? status : cancelButton)).focus({preventScroll: true});
    }
  }
  return Object.freeze({render, remove: () => section.remove()});
}
