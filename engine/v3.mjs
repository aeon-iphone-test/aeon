                                                                                                              
import {engineV2} from './v2.mjs';
import {integer, MAX_SAVE_BYTES, MAX_TAIL, record, requireValid} from './validation.mjs';
import {plainArray} from './v2-validation.mjs';
import {claimTerrain, legalActionV3, validateCommandV3, validateEventsV3, validateStateV3, validateTransitionV3} from './v3-validation.mjs';

function canonical(value         )         {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function freeze   (value   )    {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function copy   (value   )    {
  return freeze(JSON.parse(canonical(value))     );
}

function compareId(a              , b              )         {
  return Number(a.id > b.id) - Number(a.id < b.id);
}

function normalize(state         )          {
  return copy({
    ...state,
    settlements: [...state.settlements].sort(compareId),
    civilizations: [...state.civilizations].sort(compareId),
    network: {...state.network, roads: [...state.network.roads].sort(compareId)},
    politics: {...state.politics, claims: [...state.politics.claims].sort((a, b) => a.tile - b.tile)},
  });
}

function create(config                                       )          {
  const world = engineV2.create(config);
  let neighborTile = world.tiles.find(tile => tile.terrain !== 'water')?.id ?? 0;
  let closest = Infinity;
  for (const tile of world.tiles) {
    if (!claimTerrain(tile)) continue;
    // Use doubled coordinates to compare distances to the center without fractions.
    const distance = (2 * tile.x - (world.config.width - 1)) ** 2 +
      (2 * tile.y - (world.config.height - 1)) ** 2;
    if (distance < closest) {
      closest = distance;
      neighborTile = tile.id;
    }
  }
  return freeze({...world, rulesVersion: 3         , politics: {
    neighborTile, neighborName: 'Bracken League', trust: 1, compact: 'none'         ,
    charter: 'council'         , claims: [], tradedFood: 0, objective: 'border-accord'         ,
  }});
}

                                               
function fail(code                 , message        )          {
  return Object.freeze({ok: false, code, message});
}

function createPort(initial         , rules         )         {
  validateStateV3(initial);
  requireValid(typeof rules?.apply === 'function', 'Expected injected v3 rules.');
  let state = normalize(initial);
  let dispatching = false;
  const listeners = new Set                                    ();

  function dispatch(command           )            {
    if (dispatching) return fail('illegal-action', 'A dispatch is already in progress.');
    try {
      validateCommandV3(command);
      command = copy(command);
    } catch {
      return fail('invalid-command', 'Malformed command.');
    }
    if (!legalActionV3(state, command)) {
      if (command.kind === 'trade-food' && state.politics.compact !== 'open')
        return fail('illegal-action', 'Trade needs an open compact.');
      if (command.kind === 'compact' && state.politics.trust < 3)
        return fail('illegal-action', 'A compact needs trust of at least 3.');
      return fail('illegal-action', 'Invalid target or route.');
    }
    const revision = state.revision + 1;
    const tick = state.tick + Number(command.kind === 'advance');
    if (!integer(revision) || !integer(tick)) return fail('invalid-state', 'State counters exhausted.');

    dispatching = true;
    try {
      const result = rules.apply(state, command);
      record(result, ['ok'], ['state', 'events', 'code', 'message']);
      if (result.ok === false) {
        record(result, ['ok', 'code', 'message']);
        const {code, message} = result;
        requireValid((code === 'illegal-action' || code === 'invalid-command' || code === 'invalid-state') &&
          typeof message === 'string' && message.length <= 1024 && message.trim(), 'Invalid rules rejection.');
        return fail(code, message);
      }

      record(result, ['ok', 'state', 'events']);
      requireValid(result.ok === true, 'Invalid rules result.');
      validateStateV3(result.state);
      validateTransitionV3(state, result.state, command);
      validateEventsV3(result.events, result.state, tick, command);
      const events = copy(result.events);
      state = normalize({...result.state, revision, tick});
      const committed = Object.freeze({ok: true         , state, events});
      for (const listener of [...listeners]) {
        try {
          listener(state, events);
        } catch {
          // Observers cannot roll back a committed transition or suppress other observers.
        }
      }
      return committed;
    } catch {
      return fail('invalid-state', 'Gameplay rules failed or returned an invalid result.');
    } finally {
      dispatching = false;
    }
  }

  return Object.freeze({
    getState: () => state,
    dispatch,
    subscribe(listener                                    ) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  });
}

const utf8 = new TextEncoder();
function boundedBytes(text        )                          {
  requireValid(typeof text === 'string' && text.length <= MAX_SAVE_BYTES, 'Save exceeds size limit.');
  const bytes = utf8.encode(text);
  requireValid(bytes.length <= MAX_SAVE_BYTES, 'Save exceeds size limit.');
  return bytes;
}

async function hash(bytes                         )                  {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function validDigest(value         )                  {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function payload(state         , tail                      )                             {
  return {format: 'aeon-save', version: 3, rulesVersion: 3, state, tail};
}

function validateTail(value         )                                        {
  plainArray(value, MAX_TAIL);
  for (const command of value) validateCommandV3(command);
}

async function encode(state         , tail                      )                  {
  validateStateV3(state);
  validateTail(tail);
  const body = payload(normalize(state), copy(tail));
  const sha256 = await hash(boundedBytes(canonical(body)));
  const text = canonical({...body, sha256});
  boundedBytes(text);
  return text;
}

async function decode(text        )                      {
  boundedBytes(text);
  const value = JSON.parse(text)           ;
  record(value, ['format', 'version', 'rulesVersion', 'state', 'tail', 'sha256']);
  const {format, version, rulesVersion, sha256, state, tail} = value;
  requireValid(format === 'aeon-save' && version === 3 && rulesVersion === 3, 'Unsupported save version.');
  requireValid(validDigest(sha256), 'Invalid save digest.');
  validateStateV3(state);
  validateTail(tail);
  const body = payload(normalize(state), tail);
  requireValid(text === canonical({...body, sha256}), 'Save is not canonical.');
  requireValid(sha256 === await hash(boundedBytes(canonical(body))), 'Save digest mismatch.');
  return freeze({...body, sha256});
}

export async function restoreV3(text        , rules         )                  {
  const {state, tail} = await decode(text);
  const port = createPort(state, rules);
  for (const [index, command] of tail.entries()) {
    requireValid(port.dispatch(command).ok, 'Save replay failed at command ' + index + '.');
  }
  return port;
}

export const engineV3 = Object.freeze({create, createPort, encode, decode, restore: restoreV3}                   );
