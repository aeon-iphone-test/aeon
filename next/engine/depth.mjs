import {carryOreTrace} from '../gameplay/ore-work-trace.mjs';
import {carryMigrationMoves} from '../gameplay/depth-migration-trace.mjs';
import {DEPTH_VERSION, ZERO_LEDGER} from '../depth-contracts.mjs';
                                                                                                                                
import {depthGeography, generateDepthWorld} from './depth-geography.mjs';
import {depthRefusal, validateDepthCommand, validateDepthTransition, validatedDepthState} from './depth-validation.mjs';
import {integer, record, requireValid} from './validation.mjs';

export {depthGeography, generateDepthWorld};

const SAVE_FORMAT = 'aeon-depth';
const MAX_SAVE_BYTES = 2 * 1024 * 1024;
const utf8 = new TextEncoder();
const crcTable = Uint32Array.from({length: 256}, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  return crc >>> 0;
});

// Four successive zero-byte CRC transitions, from the original polynomial table.
const crcStep=(table            )=>Uint32Array.from(table,c=>(c>>>8)^crcTable[c&0xff] );
const crc1=crcStep(crcTable),crc2=crcStep(crc1),crc3=crcStep(crc2);

export function saveChecksum(bytes            )         {
  let crc = 0xffffffff, i=0;
  const length=bytes.length, groups=length-length%4;
  // Read explicit little-endian bytes, independent of host order and view alignment.
  for(;i<groups;i+=4){
    const word=crc^bytes[i] ^(bytes[i+1] <<8)^(bytes[i+2] <<16)^(bytes[i+3] <<24);
    crc=crc3[word&0xff] ^crc2[(word>>>8)&0xff] ^crc1[(word>>>16)&0xff] ^crcTable[word>>>24] ;
  }
  for(;i<length;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i] )&0xff] ;
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

const worldTexts=new WeakMap                            ();
function canonical(value         , trustedWorld                     )         {
  if(trustedWorld&&value===trustedWorld){
    const existing=worldTexts.get(trustedWorld);if(existing!==undefined)return existing;
    const text=canonical(value);worldTexts.set(trustedWorld,text);return text;
  }
  if (Array.isArray(value)) return '[' + value.map(item=>canonical(item,trustedWorld)).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value                           ;
    return '{' + Object.keys(fields).sort().map(key => JSON.stringify(key) + ':' + canonical(fields[key],trustedWorld)).join(',') + '}';
  }
  return JSON.stringify(value);
}

function immutable   (value   )    {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}

function snapshot({world, ...state}            )             {
  // The generated world is already deeply immutable; copy the smaller mutable part.
  const ordered = {...state, towns: [...state.towns].sort((a, b) => a.id - b.id),
    routes: [...state.routes].sort((a, b) => a.id - b.id)};
  const copy = immutable(JSON.parse(canonical(ordered))                             );
  carryMigrationMoves(state.ledger,copy.ledger);carryOreTrace(state.ledger,copy.ledger);
  return Object.freeze({...copy, world});
}

function refusal(reason        )              {
  return Object.freeze({ok: false, reason});
}

const ownedPorts = new WeakSet           ();

/** Fork a validated immutable snapshot for an engine-layer transaction. */
export function forkDepthPort(source           , rules            )            {
  requireValid(ownedPorts.has(source), 'Expected an engine-owned depth port.');
  return port(source.snapshot(), rules, true);
}

/** Stage one external stock posting on a private depth snapshot. */
export function forkDepthWithStockDelta(source           , rules            , townId        ,
    good          , delta        , cap        )            {
  requireValid(ownedPorts.has(source), 'Expected an engine-owned depth port.');
  const before = source.snapshot();
  const town = before.towns.find(item => item.id === townId);
  requireValid(town && Number.isSafeInteger(delta) && delta !== 0 && Object.hasOwn(town.stocks, good),
    'Invalid external stock posting.');
  const stock = town.stocks[good] + delta;
  requireValid(integer(stock, 0, cap), 'External stock posting exceeds bounds.');
  const towns = before.towns.map(item => item === town ? {...item, stocks: {...item.stocks, [good]: stock}} : item);
  const next = validatedDepthState({...before, towns}, before.world);
  return port(next, rules);
}

function port(initial            , rules            , prepared = false)            {
  requireValid(typeof rules?.step === 'function', 'Expected injected depth rules.');
  let current = prepared ? initial : snapshot(initial);
  let busy = false;
  const observers = new Set                                       ();
  const handle            = Object.freeze({
    snapshot: () => current,
    submit(command              )              {
      if (busy) return refusal('A command is already in progress.');
      busy = true;
      try {
        try {
          validateDepthCommand(command);
          command = Object.freeze({...command});
        } catch {
          return refusal('Malformed depth command.');
        }
        const blocked = depthRefusal(current, command);
        if (blocked) return refusal(blocked);
        const result = rules.step(current, command, depthGeography);
        record(result, ['ok'], ['state', 'reason']);
        if (result.ok === false) {
          record(result, ['ok', 'reason']);
          requireValid(typeof result.reason === 'string' && result.reason.trim() && result.reason.length <= 1024,
            'Invalid rules refusal.');
          return refusal(result.reason);
        }
        record(result, ['ok', 'state']);
        requireValid(result.ok === true, 'Invalid rules result.');
        const next = validatedDepthState(result.state, current.world);
        validateDepthTransition(current, next, command);
        current = snapshot(next);
        for (const observer of [...observers]) {
          try {
            observer(current);
          } catch {
            // A committed turn stays committed even if an observer throws.
          }
        }
        return Object.freeze({ok: true, state: current});
      } catch {
        return refusal('Depth rules failed or returned an invalid state.');
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                       ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  ownedPorts.add(handle);
  return handle;
}

function bounded(text         )                         {
  requireValid(typeof text === 'string' && text.length <= MAX_SAVE_BYTES &&
    utf8.encode(text).byteLength <= MAX_SAVE_BYTES, 'Depth save exceeds the 2 MiB limit.');
}

function serialize(state            )         {
  const payload = canonical({format: SAVE_FORMAT, version: DEPTH_VERSION, state},state.world);
  const body = utf8.encode(payload);
  const header = '{"checksum":"' + saveChecksum(body) + '",';
  requireValid(body.byteLength + header.length - 1 <= MAX_SAVE_BYTES, 'Depth save exceeds the 2 MiB limit.');
  return header + payload.slice(1);
}

export const depthEngine              = Object.freeze({
  newGame(seed        , rules            )            {
    const world = generateDepthWorld(seed);
    return port({version: DEPTH_VERSION, world, turn: 0, nextTownId: 1, nextRouteId: 1,
      towns: [], routes: [], ledger: ZERO_LEDGER}, rules);
  },
  resume(bytes        , rules            )            {
    bounded(bytes);
    const envelope = JSON.parse(bytes)           ;
    record(envelope, ['format', 'version', 'state', 'checksum']);
    requireValid(envelope.format === SAVE_FORMAT && envelope.version === DEPTH_VERSION, 'Unsupported depth save version.');
    const state = snapshot(validatedDepthState(envelope.state));
    requireValid(serialize(state) === bytes, 'Depth save is noncanonical or its checksum does not match.');
    return port(state, rules);
  },
  encode(state            )         {
    return serialize(snapshot(validatedDepthState(state)));
  },
});
