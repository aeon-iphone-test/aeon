import {CONTRACT} from '../contracts.mjs';
                                                                                                                                    
import {array, integer, MAX_SAVE_BYTES, MAX_SEED, MAX_SIDE, MAX_TAIL, record, requireValid, validateCommand, validateEvents, validateState} from './validation.mjs';

function canonical(value         )         {
  if (Array.isArray(value)) {
    return '[' + Array.from(value, canonical).join(',') + ']';
  }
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

function snapshot   (value   )    {
  return freeze(JSON.parse(canonical(value))     );
}

function compareId(left              , right              )         {
  if (left.id < right.id) return -1;
  return Number(left.id > right.id);
}

function normalize(state           )            {
  return snapshot({
    ...state,
    settlements: [...state.settlements].sort(compareId),
    civilizations: [...state.civilizations].sort(compareId),
  });
}

function dimension(value        )         {
  requireValid(Number.isFinite(value), 'Invalid dimension.');
  return Math.max(1, Math.min(MAX_SIDE, Math.trunc(value)));
}

function create({seed, width = 24, height = 16}                                                           )            {
  requireValid(integer(seed, 0, MAX_SEED), 'Expected a uint32 seed.');
  const config              = {seed, width: dimension(width), height: dimension(height)};
  let randomState = seed;
  function sample()         {
    // Mulberry32 with explicit uint32 arithmetic.
    randomState = (randomState + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(randomState ^ (randomState >>> 15), randomState | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return (bits ^ (bits >>> 14)) >>> 0;
  }
  const tiles = Array.from({length: config.width * config.height}, (_, id)       => {
    const x = id % config.width;
    const y = Math.floor(id / config.width);
    const roll = sample() % 100;
    const climateRoll = sample() % 100;
    const fertilityRoll = sample() % 31;
    const terrain = id === 0 ? 'plain' : roll < 19 ? 'water' : roll < 51 ? 'plain' :
      roll < 76 ? 'forest' : roll < 93 ? 'hill' : 'mountain';
    const climate = climateRoll < 20 ? 'dry' : climateRoll >= 80 ? 'cold' : 'temperate';
    const fertility = {water: 0, plain: 60, forest: 45, hill: 30, mountain: 5}[terrain];
    return {id, x, y, terrain, climate, fertility: terrain === 'water' ? 0 : fertility + fertilityRoll, owner: null};
  });
  return normalize({
    contract: CONTRACT, rulesVersion: 1, config, revision: 0, tick: 0, tiles,
    settlements: [], civilizations: [{id: 'player', name: 'First Light', era: 'foundation', knowledge: 0, cohesion: 80}],
    objective: 'early-town',
  });
}

                                             

function fail(code                 , message        )          {
  return Object.freeze({ok: false, code, message});
}

function createPort(initial           , rules               )           {
  validateState(initial);
  let state = normalize(initial);
  let dispatching = false;
  const listeners = new Set                                      ();
  return {
    getState: () => state,
    dispatch(command)          {
      if (dispatching) return fail('illegal-action', 'A dispatch is already in progress.');
      try {
        validateCommand(command);
        command = snapshot(command);
      } catch {
        return fail('invalid-command', 'Malformed command.');
      }
      if (command.kind === 'found' &&
          (!state.tiles[command.tile] || state.tiles[command.tile].terrain === 'water' ||
           state.settlements.some(settlement => settlement.tile === command.tile))) {
        return fail('illegal-action', 'Choose an unoccupied land tile.');
      }
      if (command.kind === 'priority' && !state.settlements.some(settlement => settlement.id === command.settlement)) {
        return fail('illegal-action', 'Choose an existing settlement.');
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
        const next = result.state;
        validateState(next);
        requireValid(next.revision === state.revision && next.tick === state.tick, 'Rules changed engine counters.');
        requireValid(next.config.seed === state.config.seed && next.config.width === state.config.width &&
          next.config.height === state.config.height, 'Rules changed world config.');
        for (const tile of next.tiles) {
          const previous = state.tiles[tile.id];
          requireValid(tile.terrain === previous.terrain && tile.climate === previous.climate &&
            tile.fertility === previous.fertility, 'Rules changed base terrain.');
        }
        validateEvents(result.events, next, tick);
        const events = snapshot(result.events);
        state = normalize({...next, revision, tick});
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
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

const utf8 = new TextEncoder();

function boundedBytes(text        )                          {
  requireValid(typeof text === 'string' && text.length <= MAX_SAVE_BYTES, 'Save exceeds size limit.');
  const bytes = utf8.encode(text);
  requireValid(bytes.length <= MAX_SAVE_BYTES, 'Save exceeds size limit.');
  return bytes;
}

async function digest(text        )                  {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', boundedBytes(text));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function validateTail(tail         )                                     {
  array(tail, MAX_TAIL);
  for (const command of tail) validateCommand(command);
}

async function encode(state           , tail                    )                  {
  validateState(state);
  validateTail(tail);
  const payload = {format: 'aeon-save', version: 1, rulesVersion: 1, state: normalize(state), tail: snapshot(tail)};
  const sha256 = await digest(canonical(payload));
  const text = canonical({...payload, sha256});
  boundedBytes(text);
  return text;
}

async function decode(text        )                        {
  boundedBytes(text);
  const envelope = JSON.parse(text)           ;
  record(envelope, ['format', 'version', 'rulesVersion', 'state', 'tail', 'sha256']);
  const {format, version, rulesVersion, state, tail, sha256} = envelope;
  requireValid(format === 'aeon-save' && version === 1 && rulesVersion === 1, 'Unsupported save version.');
  requireValid(typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256), 'Invalid save digest.');
  validateState(state);
  validateTail(tail);
  const payload                              = {format, version, rulesVersion, state: normalize(state), tail};
  requireValid(text === canonical({...payload, sha256}), 'Save is not canonical.');
  requireValid(sha256 === await digest(canonical(payload)), 'Save digest mismatch.');
  return freeze({...payload, sha256});
}

/** The snapshot precedes every command in the tail. Replay completes before the port is returned. */
export async function restore(text        , rules               )                    {
  const {state, tail} = await decode(text);
  const port = createPort(state, rules);
  for (const [index, command] of tail.entries()) {
    const outcome = port.dispatch(command);
    requireValid(outcome.ok, 'Save replay failed at command ' + index + '.');
  }
  return port;
}

export const engine = Object.freeze({create, createPort, encode, decode, restore}                                             );
