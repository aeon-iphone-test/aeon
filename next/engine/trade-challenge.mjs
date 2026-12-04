                                                                  
import {MAX_TOWNS, STORAGE_CAP} from '../gameplay/depth.mjs';
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';
import {CAMPAIGN_GOODS, CAMPAIGN_HORIZON} from '../gameplay/trade-campaign.mjs';
                                                                         
import {saveChecksum} from './depth.mjs';
                                                
import {MAX_PACKED_V11_BYTES, PACKED_V11_MAGIC, packV11Checkpoint, unpackV11Checkpoint} from './save-envelope.mjs';
import {tradeTrustEngine} from './trade-trust.mjs';
                                                                       
                                                           
import {array, integer, record, requireValid} from './validation.mjs';

export const TRADE_CHALLENGE_SEED = 2026;
export const TRADE_CHALLENGE_VERSION = 1         ;
export const TRADE_CHALLENGE_MAGIC = 'AEON-TRADE-CHALLENGE-1\n';
const MAX_METADATA = 16 * 1024;
export const MAX_TRADE_CHALLENGE_BYTES = MAX_PACKED_V11_BYTES + MAX_METADATA + 64;
const MAX_DELIVERY = 8;
const utf8 = new TextEncoder();

                                      
                                                   
                              
                                       
                                              
 
                                                                                                                            
                                     
                                  
                                                    
                                                                           
 

function world(state                 ) {
  return state.tradeSeason.rivalEra.era.world;
}

function flow(receipt                           , direction               )                                 {
  const counts = {food: 0, ore: 0, timber: 0, tools: 0};
  if (receipt?.[direction].realm === 1) counts[receipt.good === 'wood' ? 'timber' : receipt.good] = receipt.delivered;
  return Object.freeze(counts);
}

function relevant(receipt                           , turn        )                            {
  return receipt && receipt.turn === turn && receipt.delivered > 0 &&
    (receipt.from.realm === 1 || receipt.to.realm === 1) ? receipt : null;
}

function total(counts                                )         {
  return CAMPAIGN_GOODS.reduce((sum, good) => sum + counts[good], 0);
}

function capture(before                 , after                 , season        , imported        )                 {
  const head = world(after);
  const latest = relevant(after.tradeSeason.lastTrade, head.turn);
  const receipt = latest && latest.id !== before.tradeSeason.lastTrade?.id ? latest : null;
  const inbound = flow(receipt, 'to');
  const outbound = flow(receipt, 'from');
  // A current positive V10 receipt already passed the posting-turn treaty gate.
  const towns = head.realms[0].state.base.towns.filter(town => town.youth + town.adults + town.elders > 0);
  return Object.freeze({season, shipmentUnits: receipt?.delivered ?? 0, shipmentUnderTruce: receipt !== null,
    inbound, outbound, importedTotal: imported + total(inbound), allowanceLeft: 0,
    playerFood: towns.reduce((sum, town) => sum + town.stocks.food, 0),
    hungryTowns: towns.filter(town => town.warnings.includes('hunger')).length,
    truceActive: head.relations.some(link => link.a === 1 && trucePermitsDelivery(link, head.turn))});
}

function snapshot(underlying                 , originTurn        , records                           )                      {
  return Object.freeze({version: TRADE_CHALLENGE_VERSION, originTurn, underlying, records});
}

function open(inner                , originTurn = world(inner.snapshot()).turn,
    history                            = Object.freeze([]))                     {
  requireValid(world(inner.snapshot()).seed === TRADE_CHALLENGE_SEED, 'Trade challenge requires seed 2026.');
  let current = snapshot(inner.snapshot(), originTurn, history);
  let busy = false;
  const observers = new Set                                                ();
  return Object.freeze({
    snapshot: () => current,
    submit(command            )                       {
      if (busy) return Object.freeze({ok: false, reason: 'A command is already in progress.'});
      busy = true;
      try {
        const before = current;
        if (Object.getOwnPropertyDescriptor(command ?? {}, 'type')?.value === 'advance' && before.records.length === CAMPAIGN_HORIZON) {
          return Object.freeze({ok: false, reason: 'The trade challenge horizon has ended.'});
        }
        const result = inner.submit(command);
        if (!result.ok) return result;
        const after = result.state;
        let history = before.records;
        if (world(after).turn === world(before.underlying).turn + 1) {
          const row = capture(before.underlying, after, history.length, history.at(-1)?.importedTotal ?? 0);
          history = Object.freeze([...history, row]);
        }
        current = snapshot(after, originTurn, history);
        for (const observer of [...observers]) {
          try { observer(current); } catch { /* A committed state remains final. */ }
        }
        return Object.freeze({ok: true, state: current});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                                ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
}

function checkedFlow(value         )                                 {
  record(value, CAMPAIGN_GOODS);
  const {food, ore, timber, tools} = value;
  requireValid(integer(food, 0, MAX_DELIVERY) && integer(ore, 0, MAX_DELIVERY) &&
    integer(timber, 0, MAX_DELIVERY) && integer(tools, 0, MAX_DELIVERY), 'Invalid challenge flow.');
  return Object.freeze({food, ore, timber, tools});
}

function checkedRecords(rows         , origin        , underlying                 )                            {
  const head = world(underlying);
  requireValid(head.seed === TRADE_CHALLENGE_SEED && integer(origin, 0, head.turn), 'Invalid challenge seed or origin.');
  array(rows, CAMPAIGN_HORIZON);
  requireValid(Object.getPrototypeOf(rows) === Array.prototype && rows.length === head.turn - origin,
    'Challenge records must cover each advancing season.');
  let imported = 0;
  const latest = underlying.tradeSeason.lastTrade;
  return Object.freeze(rows.map((row, index) => {
    record(row, ['season', 'shipmentUnits', 'shipmentUnderTruce', 'inbound', 'outbound', 'importedTotal',
      'allowanceLeft', 'playerFood', 'hungryTowns', 'truceActive']);
    const inbound = checkedFlow(row.inbound);
    const outbound = checkedFlow(row.outbound);
    const moved = total(inbound) + total(outbound);
    imported += total(inbound);
    const turn = origin + index + 1;
    requireValid(row.season === index && integer(moved, 0, MAX_DELIVERY) &&
      Object.values(inbound).filter(Boolean).length + Object.values(outbound).filter(Boolean).length <= 1 &&
      row.shipmentUnits === moved && row.shipmentUnderTruce === (moved > 0) && row.importedTotal === imported &&
      row.allowanceLeft === 0 && integer(row.playerFood, 0, MAX_TOWNS * STORAGE_CAP) &&
      integer(row.hungryTowns, 0, MAX_TOWNS) && typeof row.truceActive === 'boolean' &&
      (!moved || (row.truceActive && latest && latest.turn >= turn)), 'Invalid or out-of-order challenge record.');
    if (latest?.turn === turn) {
      const receipt = relevant(latest, turn);
      const observedIn = flow(receipt, 'to');
      const observedOut = flow(receipt, 'from');
      requireValid(CAMPAIGN_GOODS.every(good => inbound[good] === observedIn[good] &&
        outbound[good] === observedOut[good]), 'Challenge flow disagrees with the authoritative receipt.');
    }
    return Object.freeze({season: index, shipmentUnits: moved, shipmentUnderTruce: moved > 0, inbound, outbound,
      importedTotal: imported, allowanceLeft: 0, playerFood: row.playerFood, hungryTowns: row.hungryTowns,
      truceActive: row.truceActive});
  }));
}

function payload(originTurn        , rows                           , packed        )         {
  return JSON.stringify({originTurn, records: rows}) + '\n' + packed;
}

export const tradeChallengeEngine = Object.freeze({
  newGame(progression             , rivals            )                     {
    return open(tradeTrustEngine.newGame(TRADE_CHALLENGE_SEED, progression, rivals));
  },
  upgrade(bytes        , progression             , rivals            )                     {
    requireValid(typeof bytes === 'string', 'Expected V11 or compact checkpoint text.');
    const inner = bytes.startsWith(PACKED_V11_MAGIC) ? unpackV11Checkpoint(bytes, progression, rivals).port :
      tradeTrustEngine.resume(bytes, progression, rivals);
    return open(inner);
  },
  encode(state                     , progression             , rivals            )         {
    record(state, ['version', 'originTurn', 'underlying', 'records']);
    requireValid(state.version === TRADE_CHALLENGE_VERSION, 'Unsupported trade challenge version.');
    const rows = checkedRecords(state.records, state.originTurn, state.underlying);
    const body = payload(state.originTurn, rows, packV11Checkpoint(tradeTrustEngine.encode(state.underlying), progression, rivals));
    const bytes = utf8.encode(body);
    const header = TRADE_CHALLENGE_MAGIC + saveChecksum(bytes) + '\n';
    requireValid(header.length + bytes.length <= MAX_TRADE_CHALLENGE_BYTES, 'Challenge checkpoint exceeds its byte limit.');
    return header + body;
  },
  resume(text        , progression             , rivals            )                     {
    requireValid(typeof text === 'string' && text.length <= MAX_TRADE_CHALLENGE_BYTES &&
      text.startsWith(TRADE_CHALLENGE_MAGIC), 'Unsupported or oversized challenge checkpoint.');
    const start = TRADE_CHALLENGE_MAGIC.length;
    const digest = text.slice(start, start + 8);
    requireValid(/^[a-f0-9]{8}$/.test(digest) && text[start + 8] === '\n', 'Invalid challenge checksum header.');
    const bodyStart = start + 9;
    const split = text.indexOf('\n', bodyStart);
    requireValid(split > bodyStart && split - bodyStart <= MAX_METADATA, 'Invalid challenge metadata size.');
    const bytes = utf8.encode(text.slice(bodyStart));
    requireValid(bytes.length + bodyStart <= MAX_TRADE_CHALLENGE_BYTES, 'Challenge checkpoint exceeds its byte limit.');
    requireValid(saveChecksum(bytes) === digest, 'Challenge checksum mismatch.');
    const value = JSON.parse(text.slice(bodyStart, split))           ;
    record(value, ['originTurn', 'records']);
    requireValid(integer(value.originTurn), 'Invalid challenge origin.');
    array(value.records, CAMPAIGN_HORIZON);
    const packed = text.slice(split + 1);
    const inner = unpackV11Checkpoint(packed, progression, rivals).port;
    const rows = checkedRecords(value.records, value.originTurn, inner.snapshot());
    requireValid(payload(value.originTurn, rows, packed) === text.slice(bodyStart), 'Noncanonical challenge checkpoint.');
    return open(inner, value.originTurn, rows);
  },
});
