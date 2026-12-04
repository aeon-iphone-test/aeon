                                                                  
import {saveChecksum} from './depth.mjs';
import {evaluateMarketLane, marketQuote, MAX_MARKET_INPUT, verifiedRoadPath} from './market-ranking.mjs';
                                                                                                                                                           
                                                
import {checkpointByteLength, MAX_PACKED_V11_BYTES, PACKED_V11_MAGIC, packV11Checkpoint, unpackV11Checkpoint} from './save-envelope.mjs';
import {forkTradeTrustPort, tradeTrustEngine} from './trade-trust.mjs';
                                                                       
import {isTradePreference} from './trade-preference.mjs';
                                                            
import {integer, record, requireValid} from './validation.mjs';

export {isTradePreference, TRADE_PREFERENCES} from './trade-preference.mjs';
                                                            
                                                                                                       
export const LOCAL_MARKET_MAGIC = 'AEON-LOCAL-MARKET-1\n';
export const INDUSTRIAL_MARKET_MAGIC = 'AEON-LOCAL-MARKET-2\n';
export const PRIORITY_INDUSTRIAL_MARKET_MAGIC = 'AEON-LOCAL-MARKET-3\n';
const ROADS_MARKET_MAGIC='AEON-LOCAL-MARKET-4\n';
                           
                                                                            
                                                                            
const MAX_METADATA = 512;
export const MAX_LOCAL_MARKET_BYTES = LOCAL_MARKET_MAGIC.length + 9 + MAX_METADATA + 1 + MAX_PACKED_V11_BYTES;
const utf8 = new TextEncoder();

                                                                                 
                                                                         
                                                                                         
                                                                             
                                                                                              
                                        
                                                
                                
                                               
                                                                      
 
                                                                                        
                                                                                    
                                                                                    
                                                                        
 

const turnOf = (state                 ) => state.tradeSeason.rivalEra.era.world.turn;

function open                          (settings   , inner                , model                  ,
    industry                                 , originTurn = turnOf(inner.snapshot()),
    lastQuote                               = null,effectivePathCost                ,projectToolDemand                   ) {
  let current                    = Object.freeze({...settings, originTurn, underlying: inner.snapshot(), lastQuote});
  let busy = false;
  const observers = new Set                                           ();
  const refuse = (reason        ) => Object.freeze({ok: false         , reason});
  const success = () => Object.freeze({ok: true         , state: current});

  function publish(next                   ) {
    current = Object.freeze(next);
    for (const observer of [...observers]) {
      try { observer(current); } catch { /* An observer cannot undo a committed change. */ }
    }
    return success();
  }

  const port                = Object.freeze({
    snapshot: () => current,
    submit(command            )                  {
      if (busy) return refuse('A command is already in progress.');
      busy = true;
      try {
        let quote                                   ;
        const preference = 'preference' in current ? current.preference : undefined;
        const draft = forkTradeTrustPort(inner, 'balanced', {model, industry, preference, effectivePathCost, projectToolDemand, onQuote: value => { quote = value; }});
        const result = draft.submit(command);
        if (!result.ok) return result;
        const previousTrade = current.underlying.tradeSeason.lastTrade;
        const trade = result.state.tradeSeason.lastTrade;
        if (trade?.id === previousTrade?.id ? quote : quote?.receiptId !== trade?.id) {
          return refuse('Market quote must match a committed delivery.');
        }
        inner = draft;
        return publish({...current, underlying: result.state, lastQuote: quote ?? current.lastQuote});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                           ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });

  function selectTradePreference(value         )                  {
    if (busy) return refuse('A command is already in progress.');
    if (!('preference' in current) || !isTradePreference(value)) return refuse('Unknown trade preference.');
    if (value === current.preference) return success();
    busy = true;
    try {
      return publish({...current, preference: value});
    } finally {
      busy = false;
    }
  }
  return {port, selectTradePreference};
}

function checkedQuote(state                 , origin         , value         ,
    model                  ,allowRoads=false)                                                                {
  requireValid(integer(origin, 0, turnOf(state)), 'Invalid market origin.');
  const trade = state.tradeSeason.lastTrade;
  if (!trade || trade.turn <= origin) {
    requireValid(value === null, 'Market quote predates market settlement.');
    return {originTurn: origin, lastQuote: null};
  }
  record(value, ['receiptId', 'indicative', 'pathCost', 'sourceNeed', 'sourceReserve', 'destinationNeed',
    'sourceQuote', 'destinationQuote', 'friction', 'net', 'indicativeValue'],allowRoads?['roads']:[]);
  const {pathCost, sourceNeed, sourceReserve, destinationNeed} = value;
  requireValid(integer(pathCost, 1, MAX_MARKET_INPUT) && integer(sourceNeed, 0, MAX_MARKET_INPUT) &&
    integer(sourceReserve, 0, MAX_MARKET_INPUT) && integer(destinationNeed, 0, MAX_MARKET_INPUT) &&
    trade.sourceBefore - sourceReserve >= trade.delivered && destinationNeed - trade.destinationBefore >= trade.delivered,
    'Invalid market quote inputs.');
  const input                  = {
    source: {realm: trade.from.realm, town: trade.from.town, good: trade.good,
      stock: trade.sourceBefore, need: sourceNeed, reserve: sourceReserve},
    destination: {realm: trade.to.realm, town: trade.to.town, good: trade.good,
      stock: trade.destinationBefore, need: destinationNeed, reserve: 0},
    route: {exists: true, cost: pathCost, capacity: trade.delivered}, treatyPermits: true,
  };
  // Historical pricing inputs came from the committed receipt. Current industry is never consulted.
  const score = evaluateMarketLane(model, input);
  const roads=value.roads===undefined?undefined:verifiedRoadPath(value.roads,pathCost);
  const expected = marketQuote(trade.id, input, score,roads);
  requireValid(score.feasible && Object.entries(expected).every(([key, item]) => key==='roads' ? JSON.stringify(value[key])===JSON.stringify(item) : value[key] === item),
    'Market quote disagrees with the committed delivery.');
  return {originTurn: origin, lastQuote: expected};
}

function marketEngine                         (version   , magic        , industry                      ) {
  return Object.freeze({
    newGame(seed        , progression             , rivals            , model                  )                     {
      return open({version}, tradeTrustEngine.newGame(seed, progression, rivals), model, industry).port;
    },
    upgrade(text        , progression             , rivals            , model                  )                     {
      requireValid(typeof text === 'string', 'Expected raw or compact V11.');
      const inner = text.startsWith(PACKED_V11_MAGIC) ? unpackV11Checkpoint(text, progression, rivals).port :
        tradeTrustEngine.resume(text, progression, rivals);
      return open({version}, inner, model, industry).port;
    },
    encode(state                     , progression             , rivals            , model                  )         {
      record(state, ['version', 'originTurn', 'underlying', 'lastQuote']);
      requireValid(state.version === version, 'Unsupported market state.');
      return writeMarket(state, magic, progression, rivals, model);
    },
    resume(text        , progression             , rivals            , model                  )                     {
      const {inner, originTurn, lastQuote} = readMarket(text, magic, progression, rivals, model);
      return open({version}, inner, model, industry, originTurn, lastQuote).port;
    },
  });
}

function writeMarket(state                                , magic        , progression             ,
    rivals            , model                  )         {
  const raw = tradeTrustEngine.encode(state.underlying);
  const checked = checkedQuote(state.underlying, state.originTurn, state.lastQuote, model,magic===ROADS_MARKET_MAGIC);
  const metadata = JSON.stringify('preference' in state ? {...checked, preference: state.preference} : checked);
  const body = metadata + '\n' + packV11Checkpoint(raw, progression, rivals);
  const bytes = utf8.encode(body);
  requireValid(metadata.length <= MAX_METADATA && magic.length + 9 + bytes.length <= MAX_LOCAL_MARKET_BYTES,
    'Market checkpoint exceeds its byte limit.');
  return magic + saveChecksum(bytes) + '\n' + body;
}

function readMarket(text        , magic        , progression             , rivals            , model                  ) {
  const limit = MAX_LOCAL_MARKET_BYTES; // All version markers have the same byte length.
  requireValid(typeof text === 'string' && text.length <= limit &&
    text.startsWith(magic), 'Unsupported or oversized market checkpoint.');
  const start = magic.length;
  const digest = text.slice(start, start + 8);
  const bodyStart = start + 9;
  const split = text.indexOf('\n', bodyStart);
  requireValid(/^[a-f0-9]{8}$/.test(digest) && text[start + 8] === '\n' && split > bodyStart &&
    split - bodyStart <= MAX_METADATA, 'Invalid market checkpoint header.');
  checkpointByteLength(text, bodyStart, text.length, limit - bodyStart);
  requireValid(saveChecksum(utf8.encode(text.slice(bodyStart))) === digest, 'Market checksum mismatch.');
  const metadata = text.slice(bodyStart, split);
  const value = JSON.parse(metadata)           ;
  const hasPriority = magic === PRIORITY_INDUSTRIAL_MARKET_MAGIC||magic===ROADS_MARKET_MAGIC;
  record(value, hasPriority ? ['originTurn', 'lastQuote', 'preference'] : ['originTurn', 'lastQuote']);
  const preference = value.preference;
  requireValid(!hasPriority || isTradePreference(preference), 'Unknown trade preference.');
  const inner = unpackV11Checkpoint(text.slice(split + 1), progression, rivals).port;
  const checked = checkedQuote(inner.snapshot(), value.originTurn, value.lastQuote, model,magic===ROADS_MARKET_MAGIC);
  requireValid(JSON.stringify(hasPriority ? {...checked, preference} : checked) === metadata, 'Noncanonical market checkpoint.');
  return {inner, ...checked, preference};
}

export const localMarketEngine = marketEngine(1, LOCAL_MARKET_MAGIC);

/** Bind the integrated declarations to an explicitly versioned market port. */
export function createIndustrialMarketEngine(industry                     ) {
  return Object.freeze({
    ...marketEngine(2, INDUSTRIAL_MARKET_MAGIC, industry),
    upgradeMarket(text        , progression             , rivals            , model                  )                     {
      const {inner, originTurn, lastQuote} = readMarket(text, LOCAL_MARKET_MAGIC, progression, rivals, model);
      return open({version: 2}, inner, model, industry, originTurn, lastQuote).port;
    },
  });
}

/** Opt in to player priorities while retaining the shared industrial pricing and settlement. */
export function createPriorityIndustrialMarketEngine(industry                     ,effectivePathCost                ,projectToolDemand                   ) {
  const magic=effectivePathCost?ROADS_MARKET_MAGIC:PRIORITY_INDUSTRIAL_MARKET_MAGIC;
  function start(inner                , model                  , preference                  = 'balanced',
      originTurn         , lastQuote                               )                               {
    const opened = open                  ({version: 3, preference}, inner, model, industry, originTurn, lastQuote,effectivePathCost,projectToolDemand);
    return Object.freeze({...opened.port, selectTradePreference: opened.selectTradePreference});
  }

  return Object.freeze({
    newGame(seed        , progression             , rivals            , model                  )                               {
      return start(tradeTrustEngine.newGame(seed, progression, rivals), model);
    },
    upgradeMarket(text        , progression             , rivals            , model                  )                               {
      requireValid(typeof text === 'string', 'Expected a V1 or V2 market checkpoint.');
      const magic = text.startsWith(INDUSTRIAL_MARKET_MAGIC) ? INDUSTRIAL_MARKET_MAGIC : LOCAL_MARKET_MAGIC;
      const {inner, originTurn, lastQuote} = readMarket(text, magic, progression, rivals, model);
      return start(inner, model, 'balanced', originTurn, lastQuote);
    },
    encode(state                               , progression             , rivals            , model                  )         {
      record(state, ['version', 'originTurn', 'underlying', 'lastQuote', 'preference']);
      requireValid(state.version === 3 && isTradePreference(state.preference), 'Unsupported priority industrial market state.');
      return writeMarket(state, magic, progression, rivals, model);
    },
    upgradeV3Market(text        , progression             , rivals           ,model                 )                             {
      requireValid(effectivePathCost,'The road market variant is disabled.');
      const {inner,originTurn,lastQuote,preference}=readMarket(text,PRIORITY_INDUSTRIAL_MARKET_MAGIC,progression,rivals,model);
      requireValid(isTradePreference(preference),'Unknown trade preference.');
      return start(inner,model,preference,originTurn,lastQuote);
    },
    resume(text        , progression             , rivals            , model                  )                               {
      const {inner, originTurn, lastQuote, preference} =
        readMarket(text, magic, progression, rivals, model);
      requireValid(isTradePreference(preference), 'Unknown trade preference.');
      return start(inner, model, preference, originTurn, lastQuote);
    },
  });
}
