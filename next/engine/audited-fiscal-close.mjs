import {withActualOreSupply} from './ore-supplier-shift.mjs';
import {closeObservedProtectedMarket,verifyObservedMarketClose} from './protected-market-close.mjs';
                                                                                            
                                                                  
                                                                         
import {trucePermitsDelivery} from '../gameplay/interrealm-window.mjs';
import {STORAGE_CAP} from '../gameplay/depth.mjs';
import {adminSlots, PROGRAM_COST} from '../gameplay/region.mjs';
import {saveChecksum} from './depth.mjs';
                                                                     
import {createPriorityIndustrialMarketEngine, MAX_LOCAL_MARKET_BYTES} from './local-market.mjs';
                                                                                               
import {affordableUnits, executableCost} from './market-ranking.mjs';
                                                                                                  
import {validateCivic, validateRegionalSeason} from './region-validation.mjs';
import {constructionWoodDemandFor, validateConstructionOrderCommand} from './construction-timber-order.mjs';
                                                                                                     
import {forkRivalEraPort, MAX_RIVAL_SAVE_BYTES, rivalEraEngine} from './rival-era.mjs';
                                                              
import {checkpointByteLength} from './save-envelope.mjs';
import {planInterrealmDelivery} from './trade-season.mjs';
import {favorsFood,isTradePreference,keepsTools} from './trade-preference.mjs';
                                                           
import {array, integer, record, requireValid} from './validation.mjs';

export const AUDITED_FISCAL_CLOSE_MAGIC = 'AEON-AUDITED-FISCAL-CLOSE-1\n';
const MAX_AUDIT_BYTES = 4096;
export const FISCAL_SEASON_MAGIC = 'AEON-FISCAL-SEASONS-1\n';
export const MAX_FISCAL_SEASONS = 8;
export const NATIVE_FISCAL_MAGIC = 'AEON-NATIVE-FISCAL-1\n';
export const NATIVE_FISCAL_V2_MAGIC = 'AEON-NATIVE-FISCAL-2\n';
export const PARTIAL_LOT_MAGIC = 'AEON-NATIVE-FISCAL-3\n';
export const EXECUTABLE_MARKET_MAGIC = 'AEON-NATIVE-FISCAL-4\n';
const NATIVE_MAGIC = {1: NATIVE_FISCAL_MAGIC, 2: NATIVE_FISCAL_V2_MAGIC, 3: PARTIAL_LOT_MAGIC,
  4: EXECUTABLE_MARKET_MAGIC}         ;
                                               
export const MAX_FISCAL_COMMANDS_PER_SEASON = 64;
const MAX_NATIVE_METADATA = 32 * 1024;
export const MAX_NATIVE_FISCAL_V2_BYTES=NATIVE_FISCAL_V2_MAGIC.length+10+MAX_NATIVE_METADATA+Math.max(MAX_LOCAL_MARKET_BYTES,MAX_RIVAL_SAVE_BYTES);
const MAX_HISTORY_BYTES = MAX_FISCAL_SEASONS * MAX_AUDIT_BYTES + 32;
const MAX_BALANCE = 10_000;
const utf8 = new TextEncoder();

                                                       

function ledger(before             , domestic             , balances                , stagedPolicies = false) {
  return domestic.realms.map(realm => {
    const prior = before.realms.find(row => row.id === realm.id) ;
    const civic = realm.state.civic;
    // The regional draft already validates any civic choices made by its bounded queue.
    if (!balances && !stagedPolicies) validateRegionalSeason(prior.state.civic, civic);
    const {receipts, spent} = civic.report;
    const opening = balances?.[realm.id] ?? prior.state.civic.treasury;
    const domesticClosing = civic.treasury;
    requireValid(opening + receipts - spent === domesticClosing, 'Audited domestic close does not reconcile.');
    requireValid([opening, receipts, spent, domesticClosing].every(value => integer(value, 0, MAX_BALANCE)),
      'Fiscal account exceeds the bounded close.');
    return {realm: realm.id, opening, receipts, spent, domesticClosing, tradeDelta: 0,
      tradeReceiptId: null                 , auditedClosing: domesticClosing};
  });
}

function account(realm       ) {
  return Object.freeze({realm: realm.id, treasury: realm.state.civic.treasury, priorities: realm.state.civic.priorities,
    people: realm.state.base.towns.reduce((sum, town) => sum + town.youth + town.adults + town.elders, 0)});
}

function protectedReserve(buyer                            )         {
  return buyer.priorities.slice(0, adminSlots(buyer.people)).reduce((total, program) => total + PROGRAM_COST[program], 0);
}

function assess(domestic             , shipment                    , quote                       , policy                     ) {
  const {from, to, turn, id, reason, delivered, promised} = shipment;
  const pair = domestic.relations.find(row => row.a === Math.min(from.realm, to.realm) && row.b === Math.max(from.realm, to.realm));
  requireValid(id === quote.receiptId && turn === domestic.turn && pair && trucePermitsDelivery(pair, turn) &&
    reason !== 'truce', 'Invalid fiscal shipment.');
  const buyer = account(domestic.realms.find(row => row.id === to.realm) );
  const seller = account(domestic.realms.find(row => row.id === from.realm) );
  const reserve = protectedReserve(buyer);
  const cost = executableCost(delivered, quote.destinationQuote);
  if (![buyer.people, seller.people, turn, pair.until].every(value => integer(value, 0, MAX_BALANCE))) {
    return {status: 'account-bound'         , cost, reserve};
  }
  const result = policy.settleTrade(Object.freeze({receiptId: id, seller: from.realm, buyer: to.realm, delivered,
    promised, reason, turn, truceUntil: pair.until}), buyer, seller, quote.destinationQuote, false, quote.pathCost);
  const refusal = buyer.treasury < cost ? 'insufficient-treasury' :
    buyer.treasury - cost < reserve ? 'would-invade-reserve' : null;
  const delta = refusal ? 0 : cost;
  requireValid(integer(cost, 1, 1000) && result.refusal === refusal && result.settled === (refusal === null) &&
    result.reserve === reserve && result.receiptId === id && result.cost === delta &&
    result.buyer.realm === buyer.realm && result.seller.realm === seller.realm &&
    result.buyer.treasury === buyer.treasury - delta && result.seller.treasury === seller.treasury + delta,
    'Payment policy returned inconsistent fiscal deltas.');
  if (refusal) return {status: refusal, cost, reserve};
  if (seller.treasury + delta > MAX_BALANCE) return {status: 'account-bound'         , cost, reserve};
  return {status: 'audited-close'         , cost, reserve};
}

                                                                                                                       

function evaluateLot(domestic             , offer                    , quote                       ,
    payment                     , partial         ) {
  const buyer = account(domestic.realms.find(realm => realm.id === offer.to.realm) );
  const affordable = partial ?
    Math.floor(100 * Math.max(0, buyer.treasury - protectedReserve(buyer)) / quote.destinationQuote) : offer.delivered;
  const units = Math.min(offer.delivered, affordable);
  // A zero-cap quote retains the existing refusal reason, and never reaches the stock posting.
  const shipment = units > 0 && units < offer.delivered ? {...offer, delivered: units, reason: 'capacity'         } : offer;
  const result = assess(domestic, shipment, quote, payment);
  const actual = result.status === 'audited-close' ? units : 0;
  requireValid(units !== 0 || result.status !== 'audited-close', 'Zero affordable units cannot settle.');
  const lot                        = partial ? Object.freeze({offered: offer.delivered, actual, affordable,
    affordabilityBinding: affordable < offer.delivered}) : undefined;
  return {result: partial && actual === 0 ? {...result, cost: 0} : result, actual, lot};
}

/** The integrated planner and project policy are supplied together. This seam owns no project lifecycle. */
                                               
                                      
                                                                                     
                                                  
   

export const PROJECT_FISCAL_ARCHIVE_MAGIC = 'AEON-PROJECT-FISCAL-ARCHIVE-1\n';
const MAX_PROJECT_ARCHIVE_METADATA = 8192;
const MAX_PROJECT_ARCHIVE_EDITS = 16;
                                                                                                             

                                                  
                                               
                                                    
                                                                                        
                                                                     
 

export const NATIVE_PROJECT_FISCAL_MAGIC = 'AEON-NATIVE-PROJECT-FISCAL-1\n';
/** Opt-in construction order port; a distinct marker so no standard reader accepts it. */
export const CONSTRUCTION_ORDER_RIVAL_STOCK_MAGIC = 'AEON-NATIVE-PROJECT-ORDERS-1\n';
const MAX_CONSTRUCTION_ORDERS = 1;

/** Attaches the single order in effect for one season; an empty order list leaves the rules exactly as they were. */
function withConstructionOrder(rules                        , order                                )                         {
  return order === null ? rules : {...rules, constructionWoodDemand: constructionWoodDemandFor(order)};
}

/** Reads a closed season's order record strictly; any other shape is refused. */
function readClosedConstructionOrders(value         , turn        )                                     {
  array(value, MAX_CONSTRUCTION_ORDERS);
  return Object.freeze(value.map(item => {
    record(item, ['id', 'town', 'amount', 'turn']);
    requireValid(typeof item.id === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(item.id) && integer(item.town, 1, 10_000) &&
      item.amount === 3 && integer(item.turn, 0, turn), 'Invalid closed construction order.');
    requireValid(item.turn === turn - 1, 'Closed construction order belongs to another season.');
    return Object.freeze({id: item.id          , town: item.town          , amount: 3, turn: item.turn          });
  }));
}
export const SELECTABLE_PROJECT_FISCAL_MAGIC = 'AEON-NATIVE-PROJECT-FISCAL-2\n';
export const PROTECTED_MEALS_PROJECT_MAGIC = 'AEON-NATIVE-PROJECT-MEALS-1\n';
export const GRANARY_DISPATCH_PROJECT_MAGIC = 'AEON-NATIVE-PROJECT-MEALS-2\n';
export const PROTECTED_MARKET_MAGIC = 'AEON-NATIVE-PROJECT-MARKET-1\n';
export const GEOGRAPHIC_RIVAL_STOCK_MAGIC = 'AEON-NATIVE-PROJECT-GEOGRAPHIC-1\n';
export const RIVAL_STOCK_MAGIC = 'AEON-NATIVE-PROJECT-RIVAL-STOCK-1\n';
export const WORKSHOP_STOCK_MAGIC = 'AEON-NATIVE-PROJECT-WORKSHOP-STOCK-1\n';
export const GUILD_SHIFTS_MAGIC = 'AEON-NATIVE-PROJECT-GUILDS-1\n';
export const PAIRED_CASTING_NATIVE_MAGIC='AEON-NATIVE-PROJECT-PAIRED-CAST-1\n';
export const CIVIC_DEVELOPMENT_NATIVE_MAGIC='AEON-NATIVE-PROJECT-CIVIC-FREIGHT-1\n';
export const MAX_PROJECT_FISCAL_BYTES = Math.max(CIVIC_DEVELOPMENT_NATIVE_MAGIC.length,PAIRED_CASTING_NATIVE_MAGIC.length,SELECTABLE_PROJECT_FISCAL_MAGIC.length,WORKSHOP_STOCK_MAGIC.length,GEOGRAPHIC_RIVAL_STOCK_MAGIC.length) + 10 + MAX_NATIVE_METADATA + MAX_RIVAL_SAVE_BYTES;
                                                                                                                          

                                                 
                                    
                              
                                  
                                                                                 
                                        
                                                                                           
                                                             
              
 

                                                                                               
                                                                                                        
                                     
                                                                                                                                                                                   
                                                                                             
                                                                   
 

                                                                                     

/** This edition closes exactly one isolated season. Its audited balances have no next-opening adapter. */
export function createAuditedFiscalClose(industry                     , payment                     ) {
  const market = createPriorityIndustrialMarketEngine(industry);

  function marketSelectionFor(domestic             , model                  , preference                 , mode               ,
      onQuote                            , projects                         ,
      observeExecutable                                      )                  {
    // Structural seam keeps the functional dependency on the integrated project planner explicit.
    const projectTerms = projects ? {projectToolDemand: projects.projectToolDemand,
      ...(projects.constructionWoodDemand ? {constructionWoodDemand: projects.constructionWoodDemand} : {})} : {};
    return {model, industry, preference, onQuote, observeExecutable, ...projectTerms, ...(mode === 4 ? {
      executableUnits(offer                 ) {
        if(preference==='hold-imports'&&offer.toRealm===1)return 0;
        if(keepsTools(preference)&&offer.fromRealm===1&&offer.good==='tools')return 0;
        const buyer = account(domestic.realms.find(realm => realm.id === offer.toRealm) );
        const seller = account(domestic.realms.find(realm => realm.id === offer.fromRealm) );
        const pair = domestic.relations.find(row => row.a === Math.min(buyer.realm, seller.realm) &&
          row.b === Math.max(buyer.realm, seller.realm));
        if (!pair || !trucePermitsDelivery(pair, domestic.turn) ||
          ![buyer.treasury, seller.treasury, buyer.people, seller.people, domestic.turn, pair.until]
            .every(value => integer(value, 0, MAX_BALANCE))) return 0;
        const units = affordableUnits(offer.physical, offer.destinationQuote,
          Math.max(0, buyer.treasury - protectedReserve(buyer)));
        const cost = executableCost(units, offer.destinationQuote);
        return seller.treasury + cost <= MAX_BALANCE && cost <= 1000 ? units : 0;
      },
    } : {})};
  }

  function planForSeason(domestic             , model                  , preference                 , mode               ,
      onQuote                            , projects                         ,
      observeExecutable                                      ) {
    if (!projects) return planInterrealmDelivery(domestic, 'balanced',
      marketSelectionFor(domestic, model, preference, mode, onQuote, undefined, observeExecutable));
    let used = false;
    const configured = {...projects, projectToolDemand(world             ) {
      requireValid(!used && world === domestic, 'Project planner inspected a different settlement draft.');
      used = true;
      return projects.projectToolDemand(world);
    }};
    const offer = projects.plan(domestic, 'balanced', marketSelectionFor(domestic, model, preference, mode, onQuote, configured, observeExecutable));
    requireValid(used, 'The planner does not implement project tool demand.');
    return offer;
  }

  function season(source              , price                  , preference                 ,
      previousReceipt                    , balances                , mode                = 1, projects                         ,
      runtime = {engine: rivalEraEngine, fork: forkRivalEraPort}) {
    const partial = mode >= 3;
    const before = source.snapshot().era.world;
    let accounts                                       ;
    let candidate                            = null;
    let quote                               = null;
    let result                                   = null;
    let lot                   = null;
    const draft = runtime.fork(source, domestic => {
      accounts = ledger(before, domestic, balances, projects !== undefined);
      const planned = planForSeason(domestic, price, preference, mode, value => { quote = value; }, projects);
      if (!planned) return;
      requireValid(quote && planned.turn === before.turn + 1 && planned.id !== previousReceipt,
        'Duplicate or unquoted delivery.');
      candidate = planned;
      const settlement = evaluateLot(domestic, planned, quote, payment, partial);
      result = settlement.result;
      lot = settlement.lot ?? null;
      if (mode === 4) requireValid(result.status === 'audited-close', 'Executable selection failed settlement.');
      if (result.status !== 'audited-close') return;
      for (const row of accounts) {
        const delta = row.realm === planned.from.realm ? result.cost : row.realm === planned.to.realm ? -result.cost : 0;
        if (delta === 0) continue;
        row.tradeDelta = delta;
        row.tradeReceiptId = planned.id;
        row.auditedClosing += delta;
      }
      return {from: {realm: planned.from.realm, town: planned.from.town},
        to: {realm: planned.to.realm, town: planned.to.town},
        good: planned.good === 'wood' ? 'timber' : planned.good, units: settlement.actual};
    }, balances);
    const advanced = draft.submit({type: 'advance'});
    requireValid(advanced.ok, advanced.ok ? '' : advanced.reason);
    requireValid(accounts && accounts.reduce((sum, row) => sum + row.tradeDelta, 0) === 0, 'Invalid fiscal close.');
    const selection = {candidate, quote, result}                                                                               
                                               ;
    const shipment = selection.candidate;
    const world = advanced.state.era.world;
    for (const row of accounts) {
      requireValid(world.realms.find(realm => realm.id === row.realm)?.state.civic.treasury === row.domesticClosing,
        'Legacy domestic closing balance changed.');
    }
    if (shipment) {
      const actual = selection.result?.status === 'audited-close' ?
        (lot                    )?.actual ?? shipment.delivered : 0;
      const key = shipment.good === 'wood' ? 'timber' : shipment.good;
      const stock = (end                            ) =>
        world.realms.find(realm => realm.id === end.realm)?.state.base.towns.find(town => town.id === end.town)?.stocks[key];
      requireValid(stock(shipment.from) === shipment.sourceBefore - actual &&
        stock(shipment.to) === shipment.destinationBefore + actual, 'Stock and fiscal close diverged.');
    }
    return {draft, details: Object.freeze({turn: world.turn,
      ...selection, ...(partial ? {lot} : {}), accounts: Object.freeze(accounts.map(row => Object.freeze(row))),
      closedWorldChecksum: saveChecksum(utf8.encode(runtime.engine.encode(advanced.state)))})};
  }

                                                    

  // Recover the pre-posting candidate from the closed world and verify the policy and both accounts.
  function verifyAudit(value         , port              , worldBytes        , price                  ,
      preference                 , mode                = 1, projects                         )        {
    const partial = mode >= 3;
    const keys = ['turn', 'candidate', 'quote', 'result', 'accounts', 'closedWorldChecksum'];
    record(value, partial ? [...keys, 'lot'] : keys);
    const world = port.snapshot().era.world;
    requireValid(value.turn === world.turn && value.closedWorldChecksum === saveChecksum(utf8.encode(worldBytes)),
      'Fiscal audit does not identify the closed world.');
    array(value.accounts, 3);
    const stored = value.accounts;
    requireValid(stored.length === 3, 'Expected three fiscal accounts.');
    let domestic = world;
    if (value.result && (value.result                   )?.status === 'audited-close') {
      const candidate = value.candidate                      ;
      requireValid(candidate && integer(candidate.delivered, 1, 10_000) && candidate.from.realm !== candidate.to.realm &&
        (['food', 'wood', 'ore', 'tools']         ).includes(candidate.good), 'Invalid posted fiscal shipment.');
      let actual = candidate.delivered;
      if (partial) {
        record(value.lot, ['offered', 'actual', 'affordable', 'affordabilityBinding']);
        requireValid(integer(value.lot.actual, 1, candidate.delivered), 'Invalid actual fiscal quantity.');
        actual = value.lot.actual;
      }
      const key = candidate.good === 'wood' ? 'timber' : candidate.good;
      let restored = 0;
      const realms = world.realms.map(realm => {
        const end = candidate.from.realm === realm.id ? candidate.from : candidate.to.realm === realm.id ? candidate.to : null;
        if (!end) return realm;
        const town = realm.state.base.towns.find(row => row.id === end.town);
        const source = end === candidate.from;
        const preStock = source ? candidate.sourceBefore : candidate.destinationBefore;
        const endStock = preStock + (source ? -actual : actual);
        requireValid(town && town.stocks[key] === endStock && integer(preStock, 0, STORAGE_CAP) &&
          preStock - endStock === (source ? actual : -actual), 'Fiscal stocks do not match the receipt.');
        restored++;
        return {...realm, state: {...realm.state, base: {...realm.state.base,
          towns: realm.state.base.towns.map(row => row === town ? {...row, stocks: {...row.stocks, [key]: preStock}} : row)}}};
      })                                    ;
      requireValid(restored === 2, 'Expected two fiscal stock postings.');
      domestic = {...world, realms};
    }
    // The saved domestic report covers every stock before any external posting.
    for (const realm of domestic.realms) validateCivic(realm.state.civic, realm.state.base, true);
    let quote                               = null;
    const candidate = planForSeason(domestic, price, preference, mode, next => { quote = next; }, projects) ?? null;
    const settlement = candidate && quote ? evaluateLot(domestic, candidate, quote, payment, partial) : null;
    const result = settlement?.result ?? null;
    const accounts = world.realms.map(realm => {
      const {treasury: domesticClosing, report: {receipts, spent}} = realm.state.civic;
      const opening = domesticClosing - receipts + spent;
      const tradeDelta = result?.status === 'audited-close' ?
        realm.id === candidate?.from.realm ? result.cost : realm.id === candidate?.to.realm ? -result.cost : 0 : 0;
      const auditedClosing = domesticClosing + tradeDelta;
      requireValid([opening, receipts, spent, domesticClosing, auditedClosing].every(n => integer(n, 0, MAX_BALANCE)),
        'Invalid bounded fiscal account.');
      return Object.freeze({realm: realm.id, opening, receipts, spent, domesticClosing, tradeDelta,
        tradeReceiptId: tradeDelta !== 0 ? candidate .id : null, auditedClosing});
    });
    const expected        = Object.freeze({turn: world.turn, candidate, quote, result,
      ...(partial ? {lot: settlement?.lot ?? null} : {}), accounts: Object.freeze(accounts),
      closedWorldChecksum: value.closedWorldChecksum});
    requireValid(JSON.stringify(value) === JSON.stringify(expected), 'Fiscal audit disagrees with the closed world.');
    return expected;
  }

  function native(source              , preference                 , rules       , anchor        , initialAudit              ,
      version               , closingPreference = preference) {
    let port = source;
    let audit = initialAudit;
    let commands                        = Object.freeze([]);
    let busy = false;
    const state = () => Object.freeze({version, preference, world: port.snapshot(), audit});
    let current = state();
    const observers = new Set                                    ();
    const snapshot = () => current;
    const refuse = (reason        ) => Object.freeze({ok: false         , reason});
    const success = () => Object.freeze({ok: true         , state: current});
    function publish() {
      current = state();
      for (const observer of [...observers]) {
        try { observer(current); } catch { /* Observers cannot undo a commit. */ }
      }
      return success();
    }
    function metadata(pending = commands) {
      return JSON.stringify(version === 1 ? {preference, audit, commands: pending} :
        {preference, closingPreference, audit, commands: pending});
    }
    const handle = Object.freeze({
      snapshot,
      submit(command            ) {
        if (busy) return refuse('Fiscal command already in progress.');
        busy = true;
        try {
          if (Object.getOwnPropertyDescriptor(command, 'type')?.value === 'advance') {
            record(command, ['type']);
            const balances = audit ? {
              1: audit.accounts.find(row => row.realm === 1) .auditedClosing,
              2: audit.accounts.find(row => row.realm === 2) .auditedClosing,
              3: audit.accounts.find(row => row.realm === 3) .auditedClosing,
            } : undefined;
            const {draft, details} = season(port, rules[2], preference, audit?.candidate?.id, balances, version);
            const closeBytes = rivalEraEngine.encode(draft.snapshot());
            verifyAudit(details, draft, closeBytes, rules[2], preference, version);
            const metadata = JSON.stringify(details);
            checkpointByteLength(metadata, 0, metadata.length, MAX_AUDIT_BYTES);
            port = draft;
            audit = details;
            closingPreference = preference;
            anchor = closeBytes;
            commands = Object.freeze([]);
          } else {
            if (commands.length >= MAX_FISCAL_COMMANDS_PER_SEASON) return refuse('Advance to refresh the fiscal command window.');
            const draft = forkRivalEraPort(port, () => undefined);
            const result = draft.submit(command);
            if (!result.ok) return result;
            const next = [...commands, Object.freeze(JSON.parse(JSON.stringify(command))              )];
            const serialized = metadata(next);
            checkpointByteLength(serialized, 0, serialized.length, MAX_NATIVE_METADATA);
            port = draft;
            commands = Object.freeze(next);
          }
          return publish();
        } catch (error) {
          return refuse(error instanceof Error ? error.message : 'Fiscal command failed.');
        } finally {
          busy = false;
        }
      },
      checkpoint() {
        const body = metadata() + '\n' + anchor;
        const magic = NATIVE_MAGIC[version];
        return magic + saveChecksum(utf8.encode(body)) + '\n' + body;
      },
    });

    const selectable = Object.freeze({
      ...handle,
      selectTradePreference(value         ) {
        if (busy) return refuse('Fiscal command already in progress.');
        if (!isTradePreference(value)) return refuse('Unknown trade preference.');
        if (value === preference) return success();
        busy = true;
        try {
          preference = value;
          return publish();
        } finally {
          busy = false;
        }
      },
      subscribe(observer                                    ) {
        observers.add(observer);
        return () => { observers.delete(observer); };
      },
    });
    return {handle, selectable};
  }

  function load(opening        , rules       ) {
    const initial = market.resume(opening, ...rules).snapshot();
    const prior = initial.underlying.tradeSeason.rivalEra;
    const source = rivalEraEngine.resume(rivalEraEngine.encode(prior), rules[0], rules[1]);
    return {initial, source};
  }

  function close(opening        , ...rules       ) {
    const {initial, source} = load(opening, rules);
    const {draft, details} = season(source, rules[2], initial.preference, initial.underlying.tradeSeason.lastTrade?.id);
    const audit = Object.freeze({version: 1         , nextOpening: 'unavailable'         , ...details});
    const metadata = JSON.stringify(audit);
    checkpointByteLength(metadata, 0, metadata.length, MAX_AUDIT_BYTES);
    return Object.freeze({audit, world: draft.snapshot(), checkpoint: AUDITED_FISCAL_CLOSE_MAGIC + metadata + '\n' + opening});
  }

  function start(opening        , ...rules       ) {
    const {initial, source} = load(opening, rules);
    let port = source;
    let latestReceipt = initial.underlying.tradeSeason.lastTrade?.id;
    let history                                                  = Object.freeze([]);
    let busy = false;
    const snapshot = () => Object.freeze({version: 1         , world: port.snapshot(), history});
    return Object.freeze({
      snapshot,
      advance() {
        requireValid(!busy && history.length < MAX_FISCAL_SEASONS, 'Fiscal season window exhausted or busy.');
        busy = true;
        try {
          const prior = history.at(-1);
          const balances = prior ? {
            1: prior.accounts.find(row => row.realm === 1) .auditedClosing,
            2: prior.accounts.find(row => row.realm === 2) .auditedClosing,
            3: prior.accounts.find(row => row.realm === 3) .auditedClosing,
          } : undefined;
          const {draft, details} = season(port, rules[2], initial.preference, latestReceipt, balances);
          const metadata = JSON.stringify(details);
          checkpointByteLength(metadata, 0, metadata.length, MAX_AUDIT_BYTES);
          if (details.result?.status === 'audited-close') latestReceipt = details.candidate?.id;
          port = draft;
          history = Object.freeze([...history, details]);
          return snapshot();
        } finally {
          busy = false;
        }
      },
      checkpoint() {
        const metadata = JSON.stringify(history);
        checkpointByteLength(metadata, 0, metadata.length, MAX_HISTORY_BYTES);
        return FISCAL_SEASON_MAGIC + metadata + '\n' + opening;
      },
    });
  }

  function readNative(bytes        , rules       , version               ) {
    const magic = NATIVE_MAGIC[version];
    requireValid(typeof bytes === 'string' && bytes.startsWith(magic) &&
      bytes.length <= magic.length + 10 + MAX_NATIVE_METADATA + Math.max(MAX_LOCAL_MARKET_BYTES, MAX_RIVAL_SAVE_BYTES),
      'Unsupported native fiscal checkpoint.');
    const head = magic.length;
    const start = head + 9;
    const split = bytes.indexOf('\n', start);
    const digest = bytes.slice(head, head + 8);
    requireValid(/^[a-f0-9]{8}$/.test(digest) && bytes[head + 8] === '\n' &&
      split > start && split - start <= MAX_NATIVE_METADATA, 'Invalid native fiscal header.');
    checkpointByteLength(bytes, start, split, MAX_NATIVE_METADATA);
    checkpointByteLength(bytes, split + 1, bytes.length, Math.max(MAX_LOCAL_MARKET_BYTES, MAX_RIVAL_SAVE_BYTES));
    requireValid(saveChecksum(utf8.encode(bytes.slice(start))) === digest, 'Native fiscal checksum mismatch.');
    const metadata          = JSON.parse(bytes.slice(start, split));
    record(metadata, version === 1 ? ['preference', 'audit', 'commands'] : ['preference', 'closingPreference', 'audit', 'commands']);
    requireValid(isTradePreference(metadata.preference), 'Unknown fiscal preference.');
    const closingPreference = version === 1 ? metadata.preference : metadata.closingPreference;
    requireValid(isTradePreference(closingPreference), 'Unknown fiscal closing preference.');
    array(metadata.commands, MAX_FISCAL_COMMANDS_PER_SEASON);
    const anchor = bytes.slice(split + 1);
    const initial = metadata.audit === null ? load(anchor, rules) : undefined;
    const source = initial?.source ?? rivalEraEngine.resume(anchor, rules[0], rules[1]);
    requireValid(!initial || initial.initial.preference === closingPreference, 'Initial fiscal preference changed.');
    const audit = metadata.audit === null ? null : verifyAudit(metadata.audit, source, anchor, rules[2], closingPreference, version);
    const opened = native(source, metadata.preference, rules, anchor, audit, version, closingPreference);
    const port = opened.handle;
    for (const command of metadata.commands) {
      requireValid(command && typeof command === 'object' &&
        Object.getOwnPropertyDescriptor(command, 'type')?.value !== 'advance', 'Invalid fiscal command tail.');
      requireValid(port.submit(command              ).ok, 'Fiscal command tail does not replay.');
    }
    requireValid(port.checkpoint() === bytes, 'Noncanonical native fiscal checkpoint.');
    return opened;
  }

  function startNativeV2(opening        , ...rules       ) {
    const {source, initial} = load(opening, rules);
    return native(source, initial.preference, rules, opening, null, 2).selectable;
  }

  function startPartialLot(opening        , ...rules       ) {
    const {source, initial} = load(opening, rules);
    return native(source, initial.preference, rules, opening, null, 3).selectable;
  }

  function startExecutableMarket(opening        , ...rules       ) {
    const {source, initial} = load(opening, rules);
    return native(source, initial.preference, rules, opening, null, 4).selectable;
  }

  // The archive covers project commands and fiscal advances. D39 retains ownership of
  // the workshop and construction command transaction, which is not part of this port.
  function projectArchive          (contract                                 ) {
    function applyEdit(value         , projects          , world             ) {
      record(value, ['type', 'town']);
      const {type, town} = value;
      requireValid(integer(town, 1, 10_000) && (type === 'start-housing-project' || type === 'cancel-housing-project'),
        'Unsupported project archive command.');
      const command                     = Object.freeze({type, town});
      const next = type === 'start-housing-project' ? contract.start(projects, world, 1, town) :
        contract.cancel(projects, 1, town);
      return {command, projects: contract.read(next, world.turn)};
    }

    function open(port              , audit       , preference                 , historicalProjects          ,
        currentProjects          , anchor        , rules       , edits                                = []) {
      const makeSnapshot = () => Object.freeze({world: port.snapshot(), audit, preference, historicalProjects, currentProjects});
      let current = makeSnapshot();
      let busy = false;
      const refuse = (reason        ) => Object.freeze({ok: false         , reason});
      const success = () => Object.freeze({ok: true         , state: current});

      function metadata(nextAudit       , historical          , projects          , changes                               ) {
        const value = JSON.stringify({preference, audit: nextAudit, historicalProjects: historical, currentProjects: projects, edits: changes});
        checkpointByteLength(value, 0, value.length, MAX_PROJECT_ARCHIVE_METADATA);
        return value;
      }

      return Object.freeze({
        snapshot: () => current,
        checkpoint() {
          const body = metadata(audit, historicalProjects, currentProjects, edits) + '\n' + anchor;
          return PROJECT_FISCAL_ARCHIVE_MAGIC + saveChecksum(utf8.encode(body)) + '\n' + body;
        },
        submit(command                                                  ) {
          if (busy) return refuse('Project fiscal archive is busy.');
          busy = true;
          try {
            const type = Object.getOwnPropertyDescriptor(command, 'type')?.value;
            if (type === 'advance') {
              record(command, ['type']);
              const opening = Object.fromEntries(audit.accounts.map(row => [row.realm, row.auditedClosing]))                 ;
              const projectRules = contract.rules(currentProjects);
              const {draft, details} = season(port, rules[2], preference, audit.candidate?.id, opening, 4, projectRules);
              const encoded = rivalEraEngine.encode(draft.snapshot());
              const checked = verifyAudit(details, draft, encoded, rules[2], preference, 4, projectRules);
              metadata(checked, currentProjects, currentProjects, []);
              port = draft;
              audit = checked;
              historicalProjects = currentProjects;
              edits = [];
              anchor = encoded;
            } else {
              requireValid(edits.length < MAX_PROJECT_ARCHIVE_EDITS, 'Project archive command window exhausted.');
              const proposed = applyEdit(command, currentProjects, port.snapshot().era.world);
              const changes = [...edits, proposed.command];
              metadata(audit, historicalProjects, proposed.projects, changes);
              currentProjects = proposed.projects;
              edits = changes;
            }
            current = makeSnapshot();
            return success();
          } catch (error) {
            return refuse(error instanceof Error ? error.message : 'Project archive command failed.');
          } finally {
            busy = false;
          }
        },
      });
    }

    return Object.freeze({
      closeOpening(opening        , value         , ...rules       ) {
        const {initial, source} = load(opening, rules);
        const projects = contract.read(value, source.snapshot().era.world.turn);
        const selected = contract.rules(projects);
        const {draft, details} = season(source, rules[2], initial.preference,
          initial.underlying.tradeSeason.lastTrade?.id, undefined, 4, selected);
        const anchor = rivalEraEngine.encode(draft.snapshot());
        const audit = verifyAudit(details, draft, anchor, rules[2], initial.preference, 4, selected);
        return open(draft, audit, initial.preference, projects, projects, anchor, rules);
      },
      resume(bytes        , ...rules       ) {
        requireValid(typeof bytes === 'string' && bytes.startsWith(PROJECT_FISCAL_ARCHIVE_MAGIC) &&
          bytes.length <= PROJECT_FISCAL_ARCHIVE_MAGIC.length + 10 + MAX_PROJECT_ARCHIVE_METADATA + MAX_RIVAL_SAVE_BYTES,
          'Unsupported project fiscal archive.');
        const head = PROJECT_FISCAL_ARCHIVE_MAGIC.length;
        const start = head + 9;
        const split = bytes.indexOf('\n', start);
        const digest = bytes.slice(head, head + 8);
        requireValid(/^[a-f0-9]{8}$/.test(digest) && bytes[head + 8] === '\n' &&
          split > start && split - start <= MAX_PROJECT_ARCHIVE_METADATA, 'Invalid project fiscal archive header.');
        checkpointByteLength(bytes, start, split, MAX_PROJECT_ARCHIVE_METADATA);
        checkpointByteLength(bytes, split + 1, bytes.length, MAX_RIVAL_SAVE_BYTES);
        requireValid(saveChecksum(utf8.encode(bytes.slice(start))) === digest, 'Project fiscal checksum mismatch.');
        const row          = JSON.parse(bytes.slice(start, split));
        record(row, ['preference', 'audit', 'historicalProjects', 'currentProjects', 'edits']);
        requireValid(isTradePreference(row.preference), 'Invalid project fiscal preference.');
        const anchor = bytes.slice(split + 1);
        const port = rivalEraEngine.resume(anchor, rules[0], rules[1]);
        const turn = port.snapshot().era.world.turn;
        const previous = contract.read(row.historicalProjects, turn);
        const stated = contract.read(row.currentProjects, turn);
        const audit = verifyAudit(row.audit, port, anchor, rules[2], row.preference, 4, contract.rules(previous));
        array(row.edits, MAX_PROJECT_ARCHIVE_EDITS);
        let projects = previous;
        const edits = row.edits.map(value => {
          const staged = applyEdit(value, projects, port.snapshot().era.world);
          projects = staged.projects;
          return staged.command;
        });
        requireValid(JSON.stringify(stated) === JSON.stringify(projects), 'Current project requests do not replay.');
        const result = open(port, audit, row.preference, previous, projects, anchor, rules, edits);
        requireValid(result.checkpoint() === bytes, 'Noncanonical project fiscal archive.');
        return result;
      },
    });
  }

  function observeExecutableMarket(world            ,price                 ,preference                ,
        projects                        ){
      let observation                                                                           ;
      const receipt=planForSeason(world,price,preference,4,()=>undefined,projects,terms=>{observation=terms;});
      requireValid(observation&&(receipt===undefined?observation.chosen===null:
        receipt.id===world.turn+':'+observation.chosen),'Executable quote observation disagrees with the winner.');
      return observation;
    }

  function nativeProjectCampaign          (adapter                                      ) {
    const {runtime} = adapter;
    const profile=adapter.profile;
    const protectedMeals=!!profile;
    const paired=profile==='geographic-paired-casting';
    const geographic=profile==='geographic-rival-stock'||paired;
    const rivalStocks=geographic||profile==='rival-stock';
    const stocks=rivalStocks||profile==='workshop-stock';
    const shifts=stocks||profile==='guild-shifts';
    const multi=shifts||profile==='protected-market';
    const orders=adapter.constructionOrders===true;
    requireValid(!orders||geographic,'Construction orders require the geographic rival-stock profile.');
    const profileMagic=orders&&paired?CIVIC_DEVELOPMENT_NATIVE_MAGIC:paired?PAIRED_CASTING_NATIVE_MAGIC:orders?CONSTRUCTION_ORDER_RIVAL_STOCK_MAGIC:geographic?GEOGRAPHIC_RIVAL_STOCK_MAGIC:rivalStocks?RIVAL_STOCK_MAGIC:stocks?WORKSHOP_STOCK_MAGIC:shifts?GUILD_SHIFTS_MAGIC:multi?PROTECTED_MARKET_MAGIC:profile==='commissioned-granary'?GRANARY_DISPATCH_PROJECT_MAGIC:PROTECTED_MEALS_PROJECT_MAGIC;
    const routing=orders&&paired?'civic-freight-scheduling-v1':paired?'geographic-paired-casting-v1':orders?'construction-orders-geographic-v1':geographic?'geographic-rival-stock-v1':rivalStocks?'rival-stock-v1':stocks?'workshop-stock-v1':shifts?'guild-shifts-v1':multi?'protected-market-v1':profile==='commissioned-granary'?'commissioned-granary-v1':'protected-meals-v1';
                                                
    function batchTerms(world            ,price                 ,preference                ,
        projects                       )                               {
      const trace=observeExecutableMarket(world,price,preference,projects);
      const primary=trace.eligible.find(x=>x.id===trace.chosen);
      return primary?{primary,additional:favorsFood(preference)?trace.eligible:[]}:undefined;
    }
    function open(port              , anchor        , anchorProjects          , audit                    ,
        historicalProjects                 , session                                , price                  ,
        preference                 , closingPreference                        , selectable         ,
        closedOrders                                     = []) {
      let projects = anchorProjects;
      let commands                                  = [];
      // Orders settled by the last close are recorded for audit replay; the pending order is rebuilt from the command tail.
      let historicalOrders                                     = closedOrders;
      let pendingOrder                                 = null;
      let busy = false;
      const snapshot = () => Object.freeze({world: port.snapshot(), audit, projects, historicalProjects, preference, closingPreference});
      let current = snapshot();
      function metadata(closed                    , historical                 , atClose          ,
          tail                                 , live = preference, closedWith = closingPreference, v2 = selectable) {
        const text = JSON.stringify(v2 ? {...(protectedMeals?{routing}:{}), preference: live, closingPreference: closedWith, audit: closed, historicalProjects: historical, anchorProjects: atClose, commands: tail, ...(orders?{historicalOrders}:{})} :
          {audit: closed, historicalProjects: historical, anchorProjects: atClose, commands: tail});
        checkpointByteLength(text, 0, text.length, MAX_NATIVE_METADATA);
        return text;
      }

      return Object.freeze({
        snapshot: () => current,
        // Read-only view of the single pending order, taken from this port's state (never from receipts or save text).
        ...(orders ? {constructionOrder()                                                                            {
          return pendingOrder === null ? null : Object.freeze({id: pendingOrder.id, town: pendingOrder.town, amount: pendingOrder.amount, turn: pendingOrder.turn});
        }} : {}),
        checkpoint() {
          const body = metadata(audit, historicalProjects, anchorProjects, commands) + '\n' + anchor;
          return (protectedMeals ? profileMagic : selectable ? SELECTABLE_PROJECT_FISCAL_MAGIC : NATIVE_PROJECT_FISCAL_MAGIC) + saveChecksum(utf8.encode(body)) + '\n' + body;
        },
        selectTradePreference(value         ) {
          if (busy) return Object.freeze({ok: false         , reason: 'Native project fiscal command already in progress.'});
          if (!isTradePreference(value,geographic)) return Object.freeze({ok: false         , reason: 'Unknown trade preference.'});
          if (value === preference) return Object.freeze({ok: true         , state: current});
          try {
            metadata(audit, historicalProjects, anchorProjects, commands, value, closingPreference, true);
            preference = value;
            selectable = true;
            current = snapshot();
            return Object.freeze({ok: true         , state: current});
          } catch (error) {
            return Object.freeze({ok: false         , reason: error instanceof Error ? error.message : 'Trade preference not saved.'});
          }
        },
        submit(command                      ,renewal      ,pairedTown        ) {
          const refuse = (reason        ) => Object.freeze({ok: false         , reason});
          if (busy) return refuse('Native project fiscal command already in progress.');
          busy = true;
          try {
            const type = Object.getOwnPropertyDescriptor(command, 'type')?.value;
            const before = port.snapshot().era.world;
            requireValid(renewal===undefined||(renewal===true&&type==='advance'&&geographic),'Invalid engine rival renewal.');
            requireValid(pairedTown===undefined||(paired&&type==='advance'&&integer(pairedTown,1,10_000)),'Invalid Paired Casting season selection.');
            if (type === 'advance') {
              record(command,Object.hasOwn(command,'harvestTown')?['type','harvestTown']:Object.hasOwn(command,'toolDispatch')?['type','toolDispatch']:Object.hasOwn(command, 'relay') ? ['type', 'relay'] : ['type']);
              const harvestTown=(command                         ).harvestTown;
              requireValid(harvestTown===undefined||port.snapshot().era.progress.technologies.includes('field-tools'),'Research Field Tools first.');
              requireValid(harvestTown===undefined||(orders&&paired&&integer(harvestTown,1,10000)&&renewal===undefined&&pairedTown===undefined),'Tool harvest requires its own normal Freight close.');
              const toolDispatch=Object.hasOwn(command,'toolDispatch')?(command                         ).toolDispatch:undefined;
              requireValid(toolDispatch===undefined||port.snapshot().era.progress.technologies.includes('freight-scheduling'),'Research Freight Scheduling first.');
              requireValid(toolDispatch===undefined||(orders&&paired&&integer(toolDispatch,1)&&renewal===undefined&&(pairedTown===undefined||
                 port.snapshot().era.progress.technologies.includes('industrial-logistics'))),'Combine dispatch and casting only with Industrial Logistics in a normal close.');
              const relay = Object.hasOwn(command, 'relay') ? (command                   ).relay : undefined;
              requireValid(relay === undefined || (multi && renewal === undefined), 'A food relay needs the observed market.');
              if(renewal) requireValid(audit&&'lots' in audit&&audit.turn===before.turn&&audit.lots.some(l=>
                l.offer.good==='food'&&l.offer.from.realm!==1&&l.offer.to.realm!==1&&l.units>0&&l.cost>0),
                'An internal rival renewal requires an actual settled food exchange.');
              const balances = audit ? Object.fromEntries(audit.accounts.map(row => [row.realm, 'auditedClosing' in row?row.auditedClosing:row.closing]))                  :
                undefined;
              let recorded                      ;
              let post          ;
              let draft              ;
              let checked             ;
              let encoded        ;
              try {
                session.begin(projects);
                const options = {...adapter.rules(projects), projectToolDemand(world             ) {
                  requireValid(recorded === undefined, 'Project terms already frozen.');
                  recorded = adapter.read(session.prepare(world), world.turn);
                  return adapter.rules(recorded).projectToolDemand(world);
                }, ...(orders && pendingOrder !== null ? {constructionWoodDemand: constructionWoodDemandFor(pendingOrder)} : {})};
                const step = multi
                  ? (()=>{const x=withActualOreSupply(before,audit,()=>closeObservedProtectedMarket(port,w=>batchTerms(w,price,preference,options),balances,renewal,relay,pairedTown,toolDispatch,harvestTown));return {draft:x.draft,details:x.audit};})()
                  : season(port, price, preference, audit&&'candidate' in audit?audit.candidate?.id:undefined, balances, 4, options, runtime);
                draft = step.draft;
                const after = draft.snapshot().era.world;
                requireValid(recorded !== undefined, 'Missing project settlement terms.');
                post = adapter.read(session.finish(command, before, after), after.turn);
                requireValid(JSON.stringify(post) === JSON.stringify(recorded), 'Advance changed projects after settlement.');
                encoded = runtime.engine.encode(draft.snapshot());
                checked = multi?verifyObservedMarketClose(after,step.details,w=>batchTerms(w,price,preference,orders ? withConstructionOrder(adapter.rules(recorded ), pendingOrder) : adapter.rules(recorded )))
                  :verifyAudit(step.details, draft, encoded, price, preference, 4, orders ? withConstructionOrder(adapter.rules(recorded), pendingOrder) : adapter.rules(recorded));
                metadata(checked, recorded, post, [], preference, preference);
              } finally {
                session.end();
              }
              port = draft;
              audit = checked;
              closingPreference = preference;
              historicalProjects = recorded ;
              historicalOrders = pendingOrder === null ? [] : [pendingOrder];
              pendingOrder = null;
              projects = post;
              anchorProjects = post;
              anchor = encoded;
              commands = [];
            } else {
              requireValid(commands.length < MAX_FISCAL_COMMANDS_PER_SEASON, 'Advance to refresh the project command window.');
              let proposed = projects;
              let draft = port;
              // Undefined leaves the pending order untouched; it is assigned only after the command is serialized.
              let nextOrder                                            ;
              if(type==='refit-distribution-road'){
                const {era}=port.snapshot(),home=era.world.realms[0] .state;
                requireValid(orders&&paired&&era.progress.objective==='achieved'&&era.progress.technologies.includes('corridor-charter'),'Research Corridor Charter before refitting this road.');
                requireValid(home.civic.report.funded.includes('roads')&&home.civic.report.funded.includes('granary'),'Fund Roads and Granary for a season before refitting.');
              }
              if(type==='set-workshop-meal-reserve')requireValid(orders&&paired&&port.snapshot().era.progress.objective==='achieved','Reach Commonwealth before enabling a workshop meal reserve.');
              if(type==='accept-work-placement')requireValid(orders&&paired&&port.snapshot().era.progress.objective==='achieved','Reach Commonwealth before voluntary work placement.');
              if(type==='build-workbench')requireValid(orders&&paired&&port.snapshot().era.progress.technologies.includes('workbench-plans'),'Research Workbench Plans in the Freight campaign first.');
              if (type === 'construction-timber-order' || type === 'cancel-construction-timber-order') {
                requireValid(orders, 'Unsupported construction order command.');
                const verdict = validateConstructionOrderCommand(command, {turn: before.turn,
                  realm1Towns: before.realms[0] .state.base.towns.map(t => ({id: t.id, housing: t.housing, timber: t.stocks.timber})),
                  playerProjectActive: (projects                                         ).some(row => row.realm === 1),
                  pending: pendingOrder});
                if (!verdict.ok) return refuse(verdict.reason);
                nextOrder = verdict.kind === 'open' ? verdict.order : null;
              } else if (type === 'start-housing-project' || type === 'cancel-housing-project') {
                record(command, ['type', 'town']);
                // The tool project and the construction order are separate decisions; neither may open while the other is pending.
                if (type === 'start-housing-project' && orders && pendingOrder !== null)
                  return refuse('A construction order is pending; that decision is separate.');
                requireValid(integer(command.town, 1, 10_000), 'Invalid project town.');
                proposed = type === 'start-housing-project' ? adapter.start(projects, before, 1, command.town) :
                  adapter.cancel(projects, 1, command.town);
              } else {
                let construction                    ;
                if (type === 'build-tool-housing') {
                  record(command, ['type', 'town']);
                  const town = command.town;
                  requireValid(integer(town, 1, 10_000) &&
                    adapter.rules(projects).projectToolDemand(before)(1, town) === 2, 'No viable player housing project.');
                  construction = town;
                }
                try {
                  session.begin(projects);
                  draft = runtime.fork(port, () => undefined);
                  const result = draft.submit(command              );
                  if (!result.ok) return result;
                  proposed = session.finish(command, before, result.state.era.world);
                  if (construction !== undefined) {
                    requireValid(adapter.rules(proposed).projectToolDemand(before)(1, construction) === 0,
                      'Construction did not finish its project.');
                  }
                } finally {
                  session.end();
                }
              }
              const next = [...commands, JSON.parse(JSON.stringify(command))                        ];
              const checked = adapter.read(proposed, before.turn);
              metadata(audit, historicalProjects, anchorProjects, next);
              commands = next;
              projects = checked;
              port = draft;
              if (nextOrder !== undefined) pendingOrder = nextOrder;
            }
            current = snapshot();
            return Object.freeze({ok: true         , state: current});
          } catch (error) {
            return refuse(error instanceof Error ? error.message : 'Native project command failed.');
          } finally {
            busy = false;
          }
        },
      });
    }

    return Object.freeze({
      newGame(seed        , progression             , price                  ) {
        const session = adapter.create(progression);
        const port = runtime.engine.newGame(seed, session.progression, session.rivals);
        const projects = adapter.read([], port.snapshot().era.world.turn);
        return open(port, runtime.engine.encode(port.snapshot()), projects, null, null, session, price, 'balanced', null, true);
      },
      resume(bytes        , progression             , price                  ) {
        requireValid(typeof bytes === 'string' &&
          (protectedMeals ? bytes.startsWith(profileMagic) :
            bytes.startsWith(SELECTABLE_PROJECT_FISCAL_MAGIC) || bytes.startsWith(NATIVE_PROJECT_FISCAL_MAGIC)) &&
          bytes.length <= MAX_PROJECT_FISCAL_BYTES, 'Unsupported native project fiscal checkpoint.');
        const v2 = protectedMeals || bytes.startsWith(SELECTABLE_PROJECT_FISCAL_MAGIC);
        const head = (protectedMeals ? profileMagic : v2 ? SELECTABLE_PROJECT_FISCAL_MAGIC : NATIVE_PROJECT_FISCAL_MAGIC).length;
        const start = head + 9;
        const split = bytes.indexOf('\n', start);
        const digest = bytes.slice(head, head + 8);
        requireValid(/^[a-f0-9]{8}$/.test(digest) && bytes[head + 8] === '\n' &&
          split > start && split - start <= MAX_NATIVE_METADATA, 'Invalid native project fiscal header.');
        checkpointByteLength(bytes, start, split, MAX_NATIVE_METADATA);
        checkpointByteLength(bytes, split + 1, bytes.length, MAX_RIVAL_SAVE_BYTES);
        requireValid(saveChecksum(utf8.encode(bytes.slice(start))) === digest, 'Native project fiscal checksum mismatch.');
        const row          = JSON.parse(bytes.slice(start, split));
        record(row, [...(protectedMeals?['routing']:[]), ...(v2 ? ['preference', 'closingPreference'] : []),
          'audit', 'historicalProjects', 'anchorProjects', 'commands', ...(orders?['historicalOrders']:[])]);
        if(protectedMeals)requireValid(row.routing===routing,'Invalid protected meals routing version.');
        const live = v2 ? row.preference : 'balanced';
        const closedWith = v2 ? row.closingPreference : row.audit === null ? null : 'balanced';
        requireValid(isTradePreference(live,geographic) && (row.audit === null ? closedWith === null : isTradePreference(closedWith,geographic)),
          'Invalid live or closing project fiscal preference.');
        array(row.commands, MAX_FISCAL_COMMANDS_PER_SEASON);
        const anchor = bytes.slice(split + 1);
        const session = adapter.create(progression);
        const port = runtime.engine.resume(anchor, session.progression, session.rivals);
        const world = port.snapshot().era.world;
        const projects = adapter.read(row.anchorProjects, world.turn);
        const previous = row.audit === null ? null : adapter.read(row.historicalProjects, world.turn);
        const closedOrders = orders ? readClosedConstructionOrders(row.historicalOrders, world.turn) : [];
        requireValid(previous !== null || closedOrders.length === 0, 'Construction order without a closed season.');
        if (previous === null) {
          const pristine = runtime.engine.newGame(world.seed, session.progression, session.rivals);
          requireValid(world.turn === 0 && row.historicalProjects === null &&
            anchor === runtime.engine.encode(pristine.snapshot()) &&
            JSON.stringify(projects) === JSON.stringify(adapter.read([], 0)), 'Invalid fresh native project opening.');
        }
        requireValid(previous === null || JSON.stringify(projects) === JSON.stringify(previous),
          'Closed project anchor disagrees with historical terms.');
        const audit = previous === null ? null : multi
          ?verifyObservedMarketClose(world,row.audit,w=>batchTerms(w,price,closedWith                   ,orders ? withConstructionOrder(adapter.rules(previous ), closedOrders[0] ?? null) : adapter.rules(previous)))
          :verifyAudit(row.audit, port, anchor, price, closedWith                   , 4, orders ? withConstructionOrder(adapter.rules(previous ), closedOrders[0] ?? null) : adapter.rules(previous));
        const result = open(port, anchor, projects, audit, previous, session, price, live, closedWith                          , v2, closedOrders);
        for (const command of row.commands) {
          requireValid(command && typeof command === 'object' &&
            Object.getOwnPropertyDescriptor(command, 'type')?.value !== 'advance' &&
            result.submit(command                        ).ok, 'Native project command tail does not replay.');
        }
        requireValid(result.checkpoint() === bytes, 'Noncanonical native project fiscal checkpoint.');
        return result;
      },
    });
  }

  return Object.freeze({
    close,
    observeExecutableMarket,
    projectArchive,
    nativeProjectCampaign,
    start,
    startNative(opening        , ...rules       ) {
      const {initial, source} = load(opening, rules);
      return native(source, initial.preference, rules, opening, null, 1).handle;
    },
    newGame(seed        , ...rules       ) {
      const initial = market.newGame(seed, ...rules).snapshot();
      const opening = market.encode(initial, ...rules);
      return startNativeV2(opening, ...rules);
    },
    startNativeV2,
    resumeNative(bytes        , ...rules       ) {
      return readNative(bytes, rules, 1).handle;
    },
    resumeNativeV2(bytes        , ...rules       ) {
      return readNative(bytes, rules, 2).selectable;
    },
    newPartialLotGame(seed        , ...rules       ) {
      const opening = market.encode(market.newGame(seed, ...rules).snapshot(), ...rules);
      return startPartialLot(opening, ...rules);
    },
    startPartialLot,
    resumePartialLot(bytes        , ...rules       ) {
      return readNative(bytes, rules, 3).selectable;
    },
    newExecutableMarketGame(seed        , ...rules       ) {
      const opening = market.encode(market.newGame(seed, ...rules).snapshot(), ...rules);
      return startExecutableMarket(opening, ...rules);
    },
    startExecutableMarket,
    resumeExecutableMarket(bytes        , ...rules       ) {
      return readNative(bytes, rules, 4).selectable;
    },
    runDisposableProjectSeason(opening        , projects                        , ...rules       ) {
      const {initial, source} = load(opening, rules);
      const {draft, details} = season(source, rules[2], initial.preference,
        initial.underlying.tradeSeason.lastTrade?.id, undefined, 4, projects);
      const bytes = rivalEraEngine.encode(draft.snapshot());
      const audit = verifyAudit(details, draft, bytes, rules[2], initial.preference, 4, projects);
      return Object.freeze({audit, world: draft.snapshot()});
    },
    resumeSeasons(bytes        , ...rules       ) {
      requireValid(typeof bytes === 'string' && bytes.startsWith(FISCAL_SEASON_MAGIC) &&
        bytes.length <= FISCAL_SEASON_MAGIC.length + MAX_HISTORY_BYTES + 1 + MAX_LOCAL_MARKET_BYTES,
        'Unsupported fiscal season checkpoint.');
      const split = bytes.indexOf('\n', FISCAL_SEASON_MAGIC.length);
      requireValid(split > FISCAL_SEASON_MAGIC.length && split - FISCAL_SEASON_MAGIC.length <= MAX_HISTORY_BYTES,
        'Invalid fiscal season metadata size.');
      checkpointByteLength(bytes, FISCAL_SEASON_MAGIC.length, split, MAX_HISTORY_BYTES);
      const history          = JSON.parse(bytes.slice(FISCAL_SEASON_MAGIC.length, split));
      requireValid(Array.isArray(history) && history.length <= MAX_FISCAL_SEASONS, 'Invalid fiscal season count.');
      const port = start(bytes.slice(split + 1), ...rules);
      for (let index = 0; index < history.length; index++) port.advance();
      requireValid(port.checkpoint() === bytes, 'Fiscal history does not reproduce.');
      return port;
    },
    resume(bytes        , ...rules       ) {
      requireValid(typeof bytes === 'string' && bytes.startsWith(AUDITED_FISCAL_CLOSE_MAGIC) &&
        bytes.length <= AUDITED_FISCAL_CLOSE_MAGIC.length + MAX_AUDIT_BYTES + 1 + MAX_LOCAL_MARKET_BYTES,
        'Unsupported audited fiscal close.');
      const split = bytes.indexOf('\n', AUDITED_FISCAL_CLOSE_MAGIC.length);
      requireValid(split > AUDITED_FISCAL_CLOSE_MAGIC.length &&
        split - AUDITED_FISCAL_CLOSE_MAGIC.length <= MAX_AUDIT_BYTES, 'Invalid fiscal audit size.');
      const reproduced = close(bytes.slice(split + 1), ...rules);
      requireValid(reproduced.checkpoint === bytes, 'Fiscal audit or committed world does not reproduce.');
      return reproduced;
    },
  });
}
