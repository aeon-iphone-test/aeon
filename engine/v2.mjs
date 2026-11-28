import {EMPTY_NETWORK} from '../m3-contracts.mjs';
                                                                                                              
import {engine} from './index.mjs';
import {integer, MAX_SAVE_BYTES, MAX_TAIL, record, requireValid} from './validation.mjs';
import {legalAction, plainArray, validateCommandV2, validateEventsV2, validateStateV2, validateTransition} from './v2-validation.mjs';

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
  });
}

const create = (config                                     )          =>
  Object.freeze({...engine.create(config), rulesVersion: 2, network: EMPTY_NETWORK});

                                               
function fail(code                 , message        )          {
  return Object.freeze({ok: false, code, message});
}

                                                                  
                                               
                             
                                                                               
 

function createPort(initial         , rules         )                {
  validateStateV2(initial);
  requireValid(typeof rules?.apply === 'function', 'Expected injected v2 rules.');
  let state = normalize(initial);
  let dispatching = false;
  const listeners = new Set                                    ();

  function dispatch(command           )            {
    if (dispatching) return fail('illegal-action', 'A dispatch is already in progress.');
    try {
      validateCommandV2(command);
      command = copy(command);
    } catch {
      return fail('invalid-command', 'Malformed command.');
    }
    if (!legalAction(state, command)) return fail('illegal-action', 'Invalid target or route.');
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
      validateStateV2(result.state);
      validateTransition(state, result.state, command);
      validateEventsV2(result.events, result.state, tick);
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
    getHead: () => head(state),
    async compareAndDispatch(expected        , command           )                     {
      const current = state;
      let revision        ;
      let sha256        ;
      try {
        record(expected, ['revision', 'sha256']);
        ({revision, sha256} = expected);
        requireValid(integer(revision) && validDigest(sha256), 'Invalid expected head.');
      } catch {
        return fail('invalid-state', 'Malformed expected head.');
      }
      if (revision !== current.revision) return fail('invalid-state', 'Stale state head.');
      try {
        validateCommandV2(command);
        command = copy(command);
      } catch {
        return fail('invalid-command', 'Malformed command.');
      }
      const actual = await head(current);
      if (sha256 !== actual.sha256 || state !== current) return fail('invalid-state', 'Stale state head.');
      return dispatch(command);
    },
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
  return {format: 'aeon-save', version: 2, rulesVersion: 2, state, tail};
}

async function head(state         )                  {
  const sha256 = await hash(utf8.encode(canonical(payload(state, []))));
  return Object.freeze({revision: state.revision, sha256});
}

function validateTail(value         )                                        {
  plainArray(value, MAX_TAIL);
  for (const command of value) validateCommandV2(command);
}

async function encode(state         , tail                      )                  {
  validateStateV2(state);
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
  requireValid(format === 'aeon-save' && version === 2 && rulesVersion === 2, 'Unsupported save version.');
  requireValid(validDigest(sha256), 'Invalid save digest.');
  validateStateV2(state);
  validateTail(tail);
  const body = payload(normalize(state), tail);
  requireValid(text === canonical({...body, sha256}), 'Save is not canonical.');
  requireValid(sha256 === await hash(boundedBytes(canonical(body))), 'Save digest mismatch.');
  return freeze({...body, sha256});
}

export async function restoreV2(text        , rules         )                         {
  const {state, tail} = await decode(text);
  const port = createPort(state, rules);
  for (const [index, command] of tail.entries()) {
    requireValid(port.dispatch(command).ok, 'Save replay failed at command ' + index + '.');
  }
  return port;
}

export const engineV2 = Object.freeze({create, createPort, encode, decode, restore: restoreV2}                   );
