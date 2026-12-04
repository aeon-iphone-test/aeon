import {STOCK} from '../depth-contracts.mjs';
                                                       
                                                                                              
import {DEPTH_TILES} from './depth-geography.mjs';
import {MAX_DEPTH_ROUTES, validateDepthCommand} from './depth-validation.mjs';
import {array, integer, record, requireValid} from './validation.mjs';

const programs = ['granary', 'roads', 'clinic']         ;
const taxBands = ['low', 'standard', 'high']         ;
const signals = ['flowing', 'source-reserve', 'destination-full', 'destination-reserve', 'capacity-budget', 'idle']         ;

function plainArray(value         , max        )                             {
  array(value, max);
  requireValid(Object.getPrototypeOf(value) === Array.prototype, 'Expected an ordinary array.');
}

function programList(value         )                                      {
  plainArray(value, programs.length);
  requireValid(value.every(item => programs.some(program => program === item)) &&
    new Set(value).size === value.length, 'Invalid or duplicate regional program.');
}

export function validateRegionCommand(value         )                                 {
  record(value, ['type'], ['band', 'priorities', 'tile', 'sponsor', 'name', 'town', 'focus', 'from', 'to', 'good', 'route', 'cargo', 'funding', 'load', 'relay', 'toolDispatch', 'harvestTown', 'turn', 'enabled', 'backer']);
  switch (value.type) {
    case 'set-tax':
      record(value, ['type', 'band']);
      requireValid(taxBands.some(band => band === value.band), 'Invalid tax band.');
      return;
    case 'set-programs':
      record(value, ['type', 'priorities']);
      programList(value.priorities);
      return;
    default:
      validateDepthCommand(value);
  }
}

function validateReport(value         , base            , current         )                                {
  record(value, ['receipts', 'spent', 'administration', 'relief', 'funded', 'deferred', 'quotes', 'deliveries']);
  requireValid(integer(value.receipts) && integer(value.spent) &&
    integer(value.administration, 0, 65_535), 'Invalid fiscal or administrative report.');
  const {relief, funded, deferred, quotes, deliveries} = value;
  record(relief, STOCK);
  requireValid(STOCK.every(good => relief[good] === 0), 'Relief must reconcile with physical stock.');
  programList(funded);
  programList(deferred);
  requireValid(funded.length <= value.administration &&
    funded.every(program => !deferred.includes(program)), 'Invalid funding or administration coverage.');

  const towns = new Map(base.towns.map(town => [town.id, town]));
  const routes = new Map(base.routes.map(route => [route.id, route]));
  plainArray(quotes, DEPTH_TILES * STOCK.length);
  plainArray(deliveries, MAX_DEPTH_ROUTES);
  if (current) {
    requireValid(quotes.length === towns.size * STOCK.length && deliveries.length === routes.size,
      'Current report does not cover every town, stock and route.');
  }
  const seen = new Set        ();
  for (const quote of quotes) {
    record(quote, ['town', 'good', 'stock', 'reserve', 'index']);
    const {town, good, stock, reserve, index} = quote;
    const resource = STOCK.find(candidate => candidate === good);
    const key = [town, resource].join('/');
    requireValid(integer(town, 1) && resource && !seen.has(key) && towns.has(town) &&
      integer(stock, 0, 65_535) && integer(reserve, 0, 65_535 * 4) && integer(index, 25, 400) &&
      (!current || stock === towns.get(town)?.stocks[resource]), 'Invalid regional quote.');
    seen.add(key);
  }
  for (const delivery of deliveries) {
    record(delivery, ['route', 'units', 'capacity', 'signal']);
    const {route, units, capacity, signal} = delivery;
    const physical = integer(route, 1) ? routes.get(route) : undefined;
    requireValid(physical && integer(units) && units === physical.lastShipped && capacity === physical.capacity &&
      signals.some(candidate => candidate === signal) && (units > 0) === (signal === 'flowing'),
      'Delivery does not match the physical route.');
    routes.delete(physical.id);
  }
}

export function validateCivic(value         , base            , current = false)                              {
  record(value, ['tax', 'treasury', 'stability', 'priorities', 'report']);
  requireValid(taxBands.some(band => band === value.tax) && integer(value.treasury) &&
    integer(value.stability, 0, 100), 'Invalid regional policy or balance.');
  programList(value.priorities);
  validateReport(value.report, base, current);
  const available = value.treasury + value.report.spent;
  requireValid(integer(available) && available >= value.report.receipts, 'Invalid persisted regional balance.');
}

export function validateRegionalSeason(before            , after            )       {
  const {receipts, spent} = after.report;
  const available = before.treasury + receipts;
  requireValid(integer(available) && spent <= available && after.treasury === available - spent,
    'Treasury does not reconcile with receipts and spend.');
  requireValid(after.tax === before.tax && after.priorities.length === before.priorities.length &&
    after.priorities.every((program, index) => program === before.priorities[index]), 'Season changed regional policy.');
  const {funded, deferred} = after.report;
  requireValid(funded.length + deferred.length === before.priorities.length &&
    before.priorities.every(program => funded.includes(program) || deferred.includes(program)),
    'Season did not account for every priority.');
}
