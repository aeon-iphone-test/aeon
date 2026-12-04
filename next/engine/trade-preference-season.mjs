                                                                  
import {saveChecksum} from './depth.mjs';
                                                
import {checkpointByteLength, MAX_PACKED_V11_BYTES, PACKED_V11_MAGIC, packV11Checkpoint, unpackV11Checkpoint} from './save-envelope.mjs';
import {isTradePreference,TRADE_PREFERENCES} from './trade-preference.mjs';
                                                            
import {forkTradeTrustPort, tradeTrustEngine} from './trade-trust.mjs';
                                                                       
import {record, requireValid} from './validation.mjs';

export {isTradePreference, TRADE_PREFERENCES} from './trade-preference.mjs';
                                                            
export const TRADE_PREFERENCE_VERSION = 1         ;
export const TRADE_PREFERENCE_MAGIC = 'AEON-TRADE-PREFERENCE-1\n';
const MAX_CHOICE_LENGTH = Math.max(...TRADE_PREFERENCES.map(value=>value.length));
export const MAX_TRADE_PREFERENCE_BYTES = MAX_PACKED_V11_BYTES + TRADE_PREFERENCE_MAGIC.length + 9 + MAX_CHOICE_LENGTH + 1;
const utf8 = new TextEncoder();

                                             
                                           
                              
                              
   
                                                                                       
                                        
                                      
                                   
                                                     
                                                                                                
                                                               
                                                                         
 

function open(initial                , preference                 )                      {
  let inner = initial;
  let current                       = Object.freeze({version: TRADE_PREFERENCE_VERSION,
    preference, underlying: inner.snapshot()});
  let busy = false;
  const observers = new Set                                                 ();
  const refuse = (reason        ) => Object.freeze({ok: false         , reason});
  const success = () => Object.freeze({ok: true         , state: current});
  function publish(next                      )                        {
    current = Object.freeze(next);
    for (const observer of [...observers]) {
      try { observer(current); } catch { /* An observer cannot undo a committed change. */ }
    }
    return success();
  }
  return Object.freeze({
    snapshot: () => current,
    submit(command            ) {
      if (busy) return refuse('A command is already in progress.');
      busy = true;
      try {
        const draft = forkTradeTrustPort(inner, current.preference);
        const result = draft.submit(command);
        if (!result.ok) return result;
        inner = draft;
        return publish({...current, underlying: result.state});
      } finally {
        busy = false;
      }
    },
    selectTradePreference(value         ) {
      if (busy) return refuse('A command is already in progress.');
      if (!isTradePreference(value)) return refuse('Unknown trade preference.');
      if (value === current.preference) return success();
      busy = true;
      try {
        return publish({...current, preference: value});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                                 ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
}

export const tradePreferenceEngine = Object.freeze({
  newGame(seed        , progression             , rivals            )                      {
    return open(tradeTrustEngine.newGame(seed, progression, rivals), 'balanced');
  },
  upgrade(v11        , progression             , rivals            )                      {
    requireValid(typeof v11 === 'string', 'Expected a V11 or compact checkpoint.');
    const inner = v11.startsWith(PACKED_V11_MAGIC) ? unpackV11Checkpoint(v11, progression, rivals).port :
      tradeTrustEngine.resume(v11, progression, rivals);
    return open(inner, 'balanced');
  },
  encode(state                      , progression             , rivals            )         {
    record(state, ['version', 'preference', 'underlying']);
    requireValid(state.version === TRADE_PREFERENCE_VERSION && isTradePreference(state.preference),
      'Unsupported trade preference state.');
    const packed = packV11Checkpoint(tradeTrustEngine.encode(state.underlying), progression, rivals);
    const body = state.preference + '\n' + packed;
    const bytes = utf8.encode(body);
    const header = TRADE_PREFERENCE_MAGIC + saveChecksum(bytes) + '\n';
    requireValid(header.length + bytes.length <= MAX_TRADE_PREFERENCE_BYTES, 'Preference checkpoint exceeds its byte limit.');
    return header + body;
  },
  resume(text        , progression             , rivals            )                      {
    requireValid(typeof text === 'string' && text.length <= MAX_TRADE_PREFERENCE_BYTES &&
      text.startsWith(TRADE_PREFERENCE_MAGIC), 'Unsupported or oversized preference checkpoint.');
    const start = TRADE_PREFERENCE_MAGIC.length;
    const digest = text.slice(start, start + 8);
    requireValid(/^[a-f0-9]{8}$/.test(digest) && text[start + 8] === '\n', 'Invalid preference checksum header.');
    const bodyStart = start + 9;
    const separator = text.indexOf('\n', bodyStart);
    requireValid(separator > bodyStart && separator - bodyStart <= MAX_CHOICE_LENGTH, 'Invalid trade preference length.');
    const preference = text.slice(bodyStart, separator);
    requireValid(isTradePreference(preference), 'Unknown trade preference.');
    checkpointByteLength(text, bodyStart, text.length, MAX_TRADE_PREFERENCE_BYTES - bodyStart);
    const bytes = utf8.encode(text.slice(bodyStart));
    requireValid(saveChecksum(bytes) === digest, 'Preference checkpoint checksum mismatch.');
    return open(unpackV11Checkpoint(text.slice(separator + 1), progression, rivals).port, preference);
  },
});
