import {jointExpedition} from '../gameplay/joint-frontier.mjs';
import {corridorRefitTerms,placementTerms,workshopProvisionTerms} from '../gameplay/depth.mjs';
import {planFrontierExpedition,planResettlement} from '../gameplay/polity-frontier-expedition.mjs';
import {DEPTH_VERSION, STOCK, TOOL_HOUSING,routeLoadMatches} from '../depth-contracts.mjs';
                                                                                                            
import {DEPTH_HEIGHT, DEPTH_TILES, DEPTH_WIDTH, depthGeography, generateDepthWorld, isGeneratedDepthWorld} from './depth-geography.mjs';
import {array, integer, MAX_SEED, record, requireValid} from './validation.mjs';

export const MAX_DEPTH_ROUTES = 512;
const MAX_LOCAL = 65_535;
const MAX_TOTAL = DEPTH_TILES * MAX_LOCAL * 4;
const focuses = ['food', 'materials', 'craft', 'mine', 'reserve-work'];
const warnings = ['hunger', 'isolated', 'crowding', 'storage-full'];
const tileKeys = ['id', 'x', 'y', 'terrain', 'climate', 'fertility', 'waterAccess', 'elevation', 'orePotential']         ;

function plainArray(value         , max        )                             {
  array(value, max);
  requireValid(Object.getPrototypeOf(value) === Array.prototype, 'Expected an ordinary array.');
}

function townName(value         )                  {
  return typeof value === 'string' && value.length <= 28 && value.trim().length > 0;
}

export function validateDepthCommand(value         )                                {
  record(value, ['type'], ['tile', 'sponsor', 'name', 'town', 'focus', 'from', 'to', 'good', 'route', 'cargo', 'funding', 'load', 'relay', 'toolDispatch', 'harvestTown', 'turn', 'enabled', 'backer']);
  switch (value.type) {
    case 'set-workshop-meal-reserve':
      record(value,['type','town','enabled']);
      requireValid(integer(value.town,1)&&typeof value.enabled==='boolean','Invalid meal reserve command.');
      return;
    case 'accept-work-placement':
      record(value,['type','from','to','turn']);
      requireValid(integer(value.from,1)&&integer(value.to,1)&&value.from!==value.to&&integer(value.turn,0),'Invalid work placement.');
      return;
    case 'found-expedition':
      record(value,['type','tile','name','sponsor'],['cargo','backer']);
      requireValid(!Object.hasOwn(value,'backer')||integer(value.backer,1)&&value.backer!==value.sponsor&&!Object.hasOwn(value,'cargo'),'Invalid joint sponsor.');
      requireValid(!Object.hasOwn(value,'cargo')||value.cargo==='workshop','Unknown expedition cargo.');
      requireValid(integer(value.tile,0,DEPTH_TILES-1)&&townName(value.name)&&integer(value.sponsor,1),'Invalid expedition command.');
      return;
    case 'found':
      record(value, ['type', 'tile', 'name']);
      requireValid(integer(value.tile, 0, DEPTH_TILES - 1) && townName(value.name), 'Invalid founding command.');
      return;
    case 'resettle-town':
      record(value,['type','town','sponsor']);
      requireValid(integer(value.town,1)&&integer(value.sponsor,1)&&value.town!==value.sponsor,'Invalid resettlement request.');
      return;
    case 'set-focus':
      record(value, ['type', 'town', 'focus']);
      requireValid(integer(value.town, 1) && focuses.some(focus => focus === value.focus), 'Invalid focus command.');
      return;
    case 'build-workbench':
    case 'build-tool-housing':
    case 'build-housing':
      record(value, ['type', 'town']);
      requireValid(integer(value.town, 1), 'Invalid town ID.');
      return;
    case 'open-route':
      record(value, ['type', 'from', 'to', 'good'], ['funding','load']);
      requireValid(!Object.hasOwn(value,'load')||routeLoadMatches(value.load,value.good),'Unknown route loading policy.');
      requireValid(!Object.hasOwn(value,'funding')||value.funding==='joint'||(value.funding==='beneficiary'&&value.good==='tools'&&value.load==='tools-order'),'Unknown route funding.');
      requireValid((value.load==='tools-order')===(value.funding==='beneficiary'),'A tool order needs beneficiary funding.');
      requireValid(integer(value.from, 1) && integer(value.to, 1) && value.from !== value.to &&
        STOCK.some(good => good === value.good), 'Invalid route command.');
      return;
    case 'set-food-road-reserve':
      record(value,['type','route','load']);
      requireValid(integer(value.route,1)&&routeLoadMatches(value.load,'food'),'Invalid food reserve command.');
      return;
    case 'refit-distribution-road':
      record(value,['type','route','turn'],['good']);
      requireValid(!Object.hasOwn(value,'good')||value.good==='timber','Unknown refit cargo.');
      requireValid(integer(value.route,1)&&integer(value.turn,0),'Invalid corridor refit.');
      return;
    case 'reuse-reserve-road':
    case 'reuse-workshop-road':
    case 'close-route':
      record(value, ['type', 'route']);
      requireValid(integer(value.route, 1), 'Invalid route ID.');
      return;
    case 'advance':
      // The optional relay key is accepted only when present; a normal advance keeps its exact shape.
      record(value, Object.hasOwn(value,'harvestTown') ? ['type','harvestTown'] : Object.hasOwn(value,'toolDispatch') ? ['type','toolDispatch'] : Object.hasOwn(value, 'relay') ? ['type', 'relay'] : ['type']);
      if(Object.hasOwn(value,'harvestTown'))requireValid(integer(value.harvestTown,1,10000),'Invalid farm town.');
      if(Object.hasOwn(value,'toolDispatch'))requireValid(integer(value.toolDispatch,1),'Invalid tools road ID.');
      if (Object.hasOwn(value, 'relay')) requireValid(integer(value.relay, 1), 'Invalid relay route ID.');
      return;
    default:
      throw new TypeError('Unknown depth command.');
  }
}

function validateWorld(value         , prior        )        {
  if (prior && value === prior) return prior;
  if (!prior && isGeneratedDepthWorld(value)) return value;
  record(value, ['seed', 'width', 'height', 'tiles']);
  requireValid(integer(value.seed, 0, MAX_SEED) && value.width === DEPTH_WIDTH &&
    value.height === DEPTH_HEIGHT, 'Invalid depth world configuration.');
  requireValid(!prior || prior.seed === value.seed, 'Rules changed the world seed.');
  plainArray(value.tiles, DEPTH_TILES);
  requireValid(value.tiles.length === DEPTH_TILES, 'Invalid tile count.');
  const generated = prior ?? generateDepthWorld(value.seed);
  for (const expected of generated.tiles) {
    const actual = value.tiles[expected.id];
    record(actual, tileKeys);
    requireValid(tileKeys.every(key => actual[key] === expected[key]), 'World does not match the seed.');
  }
  return generated;
}

function validateStock(value         , max        )                         {
  record(value, STOCK);
  requireValid(STOCK.every(key => integer(value[key], 0, max)), 'Invalid stock count.');
}

function validateLedger(value         )                              {
  record(value, ['produced', 'consumed', 'spoiled', 'births', 'deaths', 'migrated']);
  validateStock(value.produced, MAX_TOTAL);
  validateStock(value.consumed, MAX_TOTAL);
  validateStock(value.spoiled, MAX_TOTAL);
  requireValid(integer(value.births, 0, MAX_TOTAL) && integer(value.deaths, 0, MAX_TOTAL) &&
    integer(value.migrated, 0, MAX_TOTAL), 'Invalid demographic ledger.');
}

function validateTown(value         , world       , nextId        )                        {
  record(value, ['id', 'tile', 'name', 'youth', 'adults', 'elders', 'health', 'housing', 'focus', 'stocks', 'warnings'],['workbench','guardMeals']);
  requireValid(!Object.hasOwn(value,'guardMeals')||value.guardMeals===true,'Invalid meal reserve flag.');
  requireValid(!Object.hasOwn(value,'workbench')||value.workbench===true,'Invalid workbench field.');
  requireValid(integer(value.id, 1, nextId - 1) && integer(value.tile, 0, DEPTH_TILES - 1) &&
    world.tiles[value.tile].terrain !== 'water' && townName(value.name), 'Invalid town identity or site.');
  requireValid(integer(value.youth, 0, MAX_LOCAL) && integer(value.adults, 0, MAX_LOCAL) &&
    integer(value.elders, 0, MAX_LOCAL) && integer(value.health, 0, 100) && integer(value.housing, 0, MAX_LOCAL) &&
    focuses.some(focus => focus === value.focus), 'Invalid town demographics or focus.');
  validateStock(value.stocks, MAX_LOCAL);
  plainArray(value.warnings, warnings.length);
  requireValid(value.warnings.every(warning => warnings.some(allowed => allowed === warning)) &&
    new Set(value.warnings).size === value.warnings.length, 'Invalid town warnings.');
}

function validateRoute(value         , world       , towns                           , nextId        )                         {
  record(value, ['id', 'from', 'to', 'good', 'capacity', 'path', 'cost', 'lastShipped'], ['load']);
  requireValid(!Object.hasOwn(value,'load')||routeLoadMatches(value.load,value.good),'Invalid route loading policy.');
  requireValid(integer(value.id, 1, nextId - 1) && integer(value.from, 1) && integer(value.to, 1) &&
    value.from !== value.to && STOCK.some(good => good === value.good), 'Invalid route identity.');
  const from = towns.get(value.from);
  const to = towns.get(value.to);
  requireValid(from && to, 'Route endpoint does not exist.');
  const plan = depthGeography.route(world, from.tile, to.tile);
  requireValid(plan && value.cost === plan.cost && value.capacity === plan.capacity &&
    integer(value.lastShipped, 0, plan.capacity), 'Invalid route plan or shipment.');
  if (value.path !== plan.path) {
    plainArray(value.path, DEPTH_TILES);
    const path = value.path;
    requireValid(path.length === plan.path.length && plan.path.every((tile, index) => tile === path[index]),
      'Route path does not match deterministic geography.');
  }
}

export function validatedDepthState(value         , prior        )             {
  record(value, ['version', 'world', 'turn', 'nextTownId', 'nextRouteId', 'towns', 'routes', 'ledger']);
  requireValid(value.version === DEPTH_VERSION && integer(value.turn) && integer(value.nextTownId, 1) &&
    integer(value.nextRouteId, 1), 'Invalid depth version or counters.');
  const world = validateWorld(value.world, prior);
  plainArray(value.towns, DEPTH_TILES);
  plainArray(value.routes, MAX_DEPTH_ROUTES);
  validateLedger(value.ledger);
  const towns = new Map              ();
  const occupied = new Set        ();
  for (const town of value.towns) {
    validateTown(town, world, value.nextTownId);
    requireValid(!towns.has(town.id) && !occupied.has(town.tile), 'Duplicate town ID or site.');
    towns.set(town.id, town);
    occupied.add(town.tile);
  }
  const routeIds = new Set        ();
  const lanes = new Set        ();
  for (const route of value.routes) {
    validateRoute(route, world, towns, value.nextRouteId);
    const lane = [route.from, route.to, route.good].join('/');
    requireValid(!routeIds.has(route.id) && !lanes.has(lane), 'Duplicate route.');
    routeIds.add(route.id);
    lanes.add(lane);
  }
  return {...value, world}                         ;
}

export function depthRefusal(state            , command              )                     {
  switch (command.type) {
    case 'set-workshop-meal-reserve': {
      const t=state.towns.find(t=>t.id===command.town);
      return t?.focus==='craft'&&Boolean(t.guardMeals)!==command.enabled?undefined:'Change the meal reserve on a Craft town.';
    }
    case 'accept-work-placement':
      return placementTerms(state,depthGeography,command.from,command.to,command.turn)?undefined:'No safe work placement.';
    case 'found-expedition':
      if(!(command.backer===undefined?planFrontierExpedition(state,depthGeography,command.sponsor,command.tile,command.cargo):jointExpedition(state,depthGeography,command.sponsor,command.backer,command.tile)))return 'Sponsor cannot fund this expedition safely.';
      if(!integer(state.nextTownId+1))return 'Town IDs exhausted.';
      return;
    case 'found':
      if (state.world.tiles[command.tile].terrain === 'water' || state.towns.some(town => town.tile === command.tile))
        return 'Choose an unoccupied land tile.';
      if (!integer(state.nextTownId + 1)) return 'Town IDs exhausted.';
      return;
    case 'resettle-town':
      return planResettlement(state,depthGeography,command.town,command.sponsor)?undefined:'No funded resettlement plan.';
    case 'set-focus':
    case 'build-workbench':
    case 'build-tool-housing':
    case 'build-housing':
      if (!state.towns.some(town => town.id === command.town)) return 'Choose an existing town.';
      return;
    case 'open-route': {
      const from = state.towns.find(town => town.id === command.from);
      const to = state.towns.find(town => town.id === command.to);
      if (!from || !to || !depthGeography.route(state.world, from.tile, to.tile)) return 'No walkable route between those towns.';
      if (state.routes.length >= MAX_DEPTH_ROUTES || !integer(state.nextRouteId + 1)) return 'Route capacity exhausted.';
      if (state.routes.some(route => route.from === command.from && route.to === command.to && route.good === command.good))
        return 'That directed commodity route already exists.';
      return;
    }
    case 'set-food-road-reserve': {
      const existing=state.routes.find(r=>r.id===command.route&&r.good==='food'&&(r.load==='reserve'||r.load==='food-buffer'));
      if(!existing||existing.load===command.load)return 'Choose a different target on an existing food reserve road.';
      return;
    }
    case 'refit-distribution-road':
      return corridorRefitTerms(state,depthGeography,command.route,command.turn,command.good)?undefined:'No valid dormant corridor to refit.';
    case 'reuse-workshop-road':
      return workshopProvisionTerms(state,depthGeography,command.route)?undefined:'Workshop corridor is not ready for provisioning.';
    case 'reuse-reserve-road':
      if (!state.routes.some(r=>r.id===command.route&&r.load==='reserve'&&r.good==='food'&&r.lastShipped===0))return 'Choose an idle reserve food road.';
      return;
    case 'close-route':
      if (!state.routes.some(route => route.id === command.route)) return 'Choose an existing route.';
      return;
    case 'advance':
      if (!integer(state.turn + 1)) return 'Turn counter exhausted.';
      return;
  }
}

export function validateDepthTransition(before            , after            , command              )       {
  const advancing = command.type === 'advance';
  const founding = command.type === 'found'||command.type==='found-expedition';
  const terms=command.type==='found-expedition'?(command.backer===undefined?planFrontierExpedition(before,depthGeography,command.sponsor,command.tile,command.cargo):jointExpedition(before,depthGeography,command.sponsor,command.backer,command.tile)):null;
  const resettle=command.type==='resettle-town'?planResettlement(before,depthGeography,command.town,command.sponsor):null;
  requireValid(command.type!=='resettle-town'||resettle,'Invalid resettlement plan.');
  const placement=command.type==='accept-work-placement'?placementTerms(before,depthGeography,command.from,command.to,command.turn):null;
  requireValid(command.type!=='accept-work-placement'||placement,'Invalid work placement.');
  const opening = command.type === 'open-route';
  const closing = command.type==='close-route';
  const refit=command.type==='refit-distribution-road'?corridorRefitTerms(before,depthGeography,command.route,command.turn,command.good):null;
  requireValid(command.type!=='refit-distribution-road'||refit,'Invalid corridor refit.');
  const reuse=command.type==='reuse-reserve-road'?before.routes.find(r=>r.id===command.route):undefined;
  const provision=command.type==='reuse-workshop-road'?workshopProvisionTerms(before,depthGeography,command.route):null;
  requireValid(command.type!=='reuse-workshop-road'||provision,'Invalid provision conversion.');
  requireValid(after.turn === before.turn + Number(advancing) &&
    after.nextTownId === before.nextTownId + Number(founding) &&
    after.nextRouteId === before.nextRouteId + Number(opening), 'Invalid turn or ID transition.');
  requireValid(after.towns.length === before.towns.length + Number(founding) &&
    after.routes.length === before.routes.length + Number(opening) - Number(closing), 'Unexpected town or route count.');

  const towns = new Map(after.towns.map(town => [town.id, town]));
  const openedRoute = opening ? after.routes.find(route => route.id === before.nextRouteId) : undefined;
  for (const town of before.towns) {
    const next = towns.get(town.id);
    const setting = command.type === 'set-focus' && command.town === town.id;
    const arrival=resettle?.town===town.id?resettle:null;
    const building = command.type === 'build-housing' && command.town === town.id;
    const guard=command.type==='set-workshop-meal-reserve'&&command.town===town.id;
    requireValid(next?.guardMeals===(guard?(command.enabled?true:undefined):town.guardMeals),'Unexpected meal reserve transition.');
    const benchBuilding=command.type==='build-workbench'&&command.town===town.id;
    requireValid(next?.workbench===(benchBuilding?true:town.workbench)&&(!benchBuilding||town.workbench===undefined),'Unexpected workbench transition.');
    const toolBuilding = command.type === 'build-tool-housing' && command.town === town.id;
    requireValid(next && next.tile === town.tile && next.name === town.name &&
      next.focus === (arrival?'food':setting ? command.focus : town.focus) &&
      (toolBuilding ? next.housing <= TOOL_HOUSING.max && next.housing === town.housing + TOOL_HOUSING.beds : building ? next.housing > town.housing : next.housing === town.housing), 'Unexpected town identity, focus or housing change.');
    if (!advancing) {
      const named=terms??resettle,pledge=named?.sponsorId===town.id?named:null,invoice=(named?.backerId??named?.sponsorId)===town.id?named:null;
      requireValid(next.youth===town.youth-(pledge?.crew.youth??0)+(arrival?.crew.youth??0)&&
        next.adults===town.adults-(pledge?.crew.adults??0)+(arrival?.crew.adults??0)+Number(placement?.b.id===town.id)-Number(placement?.a.id===town.id)&&next.elders===town.elders&&
        next.health === (arrival?.health??town.health) && STOCK.every(key => {
          if(refit?.origin.id===town.id&&(key==='timber'||key==='tools'||key==='ore'))return next.stocks[key]===town.stocks[key]-refit[key];
          if(key==='food'&&placement?.a.id===town.id)return next.stocks[key]===town.stocks[key]-placement.food;
          if(benchBuilding&&(key==='timber'||key==='ore'))return next.stocks[key]===town.stocks[key]-1;
          if (toolBuilding && (key === 'timber' || key === 'tools')) return next.stocks[key] === town.stocks[key] - TOOL_HOUSING[key];
          if(key==='timber'&&reuse?.from===town.id)return next.stocks[key]===town.stocks[key]-1;
          if(key==='timber'&&provision?.from.id===town.id)return next.stocks[key]===town.stocks[key]-provision.cost.timber;
          if(key==='tools'&&provision?.to.id===town.id)return next.stocks[key]===town.stocks[key]-provision.cost.tools;
          if (key === 'timber' && building) return next.stocks[key] < town.stocks[key];
          if (key==='timber'&&opening&&(command.from===town.id||((command.funding==='joint'||command.funding==='beneficiary')&&command.to===town.id))) {
            if(!openedRoute)return false;
            const origin=before.towns.find(t=>t.id===command.from) ;
            const sourceCharge=command.funding==='beneficiary'?0:command.funding==='joint'?Math.min(openedRoute.cost,origin.stocks.timber):openedRoute.cost;
            if(command.funding==='beneficiary'&&command.to===town.id&&town.stocks.timber<openedRoute.cost+TOOL_HOUSING.timber)return false;
            const charge=command.from===town.id?sourceCharge:openedRoute.cost-sourceCharge;
            return charge<=town.stocks.timber&&next.stocks[key]===town.stocks[key]-charge;
          }
          return next.stocks[key]===town.stocks[key]-(invoice?.cargo[key]??0)-(key==='food'?(invoice?.travelFood??0):0)+(arrival?.cargo[key]??0);
        }),
        'Unexpected demographic or stock change outside a season.');
    }
  }
  if (founding) {
    const founded = towns.get(before.nextTownId);
    requireValid(founded?.guardMeals===undefined,'A new town does not inherit a meal reserve policy.');
    requireValid(founded?.workbench===undefined,'A founded town cannot have a workbench.');
    requireValid(founded && founded.tile === command.tile && founded.name.trim() === command.name.trim(), 'Invalid new town.');
    if(command.type==='found-expedition')requireValid(terms&&founded.youth===terms.crew.youth&&founded.adults===terms.crew.adults&&
      founded.elders===terms.crew.elders&&STOCK.every(k=>founded.stocks[k]===terms.cargo[k]),'Expedition cargo and population must come from the sponsor.');
  }

  const routes = new Map(after.routes.map(route => [route.id, route]));
  for (const route of before.routes) {
    const next = routes.get(route.id);
    if (closing && route.id === command.route) {
      requireValid(!next, 'Requested route was not closed.');
    } else if(command.type==='set-food-road-reserve'&&route.id===command.route){
      requireValid(route.good==='food'&&routeLoadMatches(route.load,'food')&&command.load!==route.load&&next&&next.from===route.from&&
        next.to===route.to&&next.good===route.good&&next.load===command.load&&next.lastShipped===route.lastShipped&&
        next.cost===route.cost&&next.capacity===route.capacity&&JSON.stringify(next.path)===JSON.stringify(route.path),'Unexpected reserve road revision.');
    } else if(refit?.r.id===route.id){
      requireValid(next&&next.from===route.from&&next.to===route.to&&next.good===refit.good&&next.load===(refit.good==='food'?'food-buffer':undefined)&&
        next.lastShipped===0&&next.cost===route.cost&&next.capacity===route.capacity&&JSON.stringify(next.path)===JSON.stringify(route.path),
        'Refitting cannot change the road identity or create capacity.');
    } else if(provision?.route.id===route.id){
      requireValid(next&&next.from===route.from&&next.to===route.to&&next.good==='food'&&next.load==='food-buffer'&&
        next.lastShipped===0&&next.cost===route.cost&&next.capacity===route.capacity&&JSON.stringify(next.path)===JSON.stringify(route.path),
        'Unexpected provisioning corridor identity.');
    } else if(reuse?.id===route.id) {
      requireValid(route.load==='reserve'&&route.good==='food'&&route.lastShipped===0&&next&&next.from===route.from&&next.to===route.to&&
        next.good==='timber'&&next.load===undefined&&next.lastShipped===0&&next.cost===route.cost&&next.capacity===route.capacity&&
        JSON.stringify(next.path)===JSON.stringify(route.path),'Unexpected reused road identity.');
    } else {
      requireValid(next && next.from === route.from && next.to === route.to && next.good === route.good && next.load===route.load &&
        (advancing || next.lastShipped === route.lastShipped), 'Unexpected existing route change.');
    }
  }
  if (opening) {
    const opened = routes.get(before.nextRouteId);
    requireValid(opened && opened.from === command.from && opened.to === command.to &&
      opened.good === command.good && opened.load===command.load && opened.lastShipped === 0, 'Invalid new route.');
  }
  if (advancing) validateConservation(before, after);
}

function validateConservation(before            , after            )       {
  const population = (state            ) => state.towns.reduce((sum, town) => sum + town.youth + town.adults + town.elders, 0);
  const stock = (state            , key             ) => state.towns.reduce((sum, town) => sum + town.stocks[key], 0);
  const {births, deaths, produced, consumed, spoiled} = after.ledger;
  requireValid(population(after) === population(before) + births - deaths, 'Population ledger does not reconcile.');
  for (const key of STOCK) {
    requireValid(stock(after, key) === stock(before, key) + produced[key] - consumed[key] - spoiled[key],
      'Stock ledger does not reconcile.');
  }
}
