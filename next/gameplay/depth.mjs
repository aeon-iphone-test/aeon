import {doesSeasonalCraft} from './seasonal-craft.mjs';
import {industrialFieldDestination} from './industrial-order-scope.mjs';
import {mineForSpareFreight,postSpareFreight} from './spare-freight.mjs';
import {jointExpedition} from './joint-frontier.mjs';
import {canReclaimForPaidSupply} from '../engine/ore-supplier-shift.mjs';
import {orderWorkshopRuns} from '../engine/autonomous-tool-order.mjs';
import {tracingOre,attachOreTrace} from './ore-work-trace.mjs';
import {cycleCropLimit} from './regional-dry-spells.mjs';
import {pairedBatchPlan} from './paired-casting.mjs';
import {nearestViableDestination} from './depth-migration-destination.mjs';
import {attachMigrationMoves} from './depth-migration-trace.mjs';
                                                               
import {allocateWorkshopWorkers} from './depth-work-allocation.mjs';
import {planFrontierExpedition,planResettlement} from './polity-frontier-expedition.mjs';
import {protectedFoodDispatch} from './depth-food-dispatch.mjs';
// D1 depth rules: living settlements and a regional economy on the supplied Geography.
// Pure and deterministic: no Date, no randomness, no I/O, no engine imports. Iteration is in stable id order.
// Each call returns a new frozen state, or a refusal that leaves the input untouched.
import {DEPTH_VERSION, STOCK, TOOL_HOUSING, ZERO_STOCK,routeLoadMatches,WORKSHOP_PROVISION_COST} from '../depth-contracts.mjs';
             
          
               
              
             
             
        
            
        
         
        
           
          
       
       
             
          
        
                                

// ---- Model constants (integers). Changing any of these is a rules change and needs DOT coordination. ----
export const STORAGE_CAP = 40;          // per good, per town
export const HOUSING_START = 8;
export const HOUSING_MAX = TOOL_HOUSING.max;
export const HOUSING_STEP = 2;
export const HOUSING_COST_TIMBER = 3;
export const MAX_TOWNS = 12;
export const MAX_ROUTES = 32;
export const ROUTE_TIMBER_CAP = 40;     // refuse routes whose opening cost exceeds this
export const FOUNDING_SPACING = 3;      // Chebyshev distance to every other town
export const NAME_MIN = 1;
export const NAME_MAX = 28;
export const ENDOWMENT        = Object.freeze({food: 14, timber: 6, ore: 2, tools: 0});
export const START_HEALTH = 80;
export const START_COHORT = Object.freeze({youth: 2, adults: 4, elders: 1});
export const FARM_PER_WORKER = 2;       // food per worker on food focus, before seasonal percentages
// Workers: every adult, plus half of the youth (rounded down). Elders do not work.
export const workersOf = (t                                 ) => t.adults + Math.floor(t.youth / 2);
export const HEALTH_MAX = 100;
export const HEALTH_FLOOR_RECOVERY = 20; // health after a collapse-death
export const WINTER_EXTRA_DIVISOR = 4;   // winter adds ceil(people / 4) to food demand

// Seasonal percentages (0 spring, 1 summer, 2 autumn, 3 winter). Models of seasonal stress, not real weather.
const FOOD_PCT                                               = Object.freeze({
  temperate: Object.freeze([100, 120, 100, 40]),
  dry: Object.freeze([110, 60, 90, 70]),
  cold: Object.freeze([60, 100, 70, 10]),
});
const MATERIAL_PCT                    = Object.freeze([100, 100, 100, 60]);
const WINTER         = 3;

const LAND                     = Object.freeze(['plain', 'forest', 'hill', 'mountain']);
const KEYS                      = STOCK;
const FOCUSES                   = Object.freeze(['food', 'materials', 'craft', 'mine', 'reserve-work']);

                                                   
// Working copy of a town during a season: mutable counts and stocks. Frozen again on output.
                                                                         

const refuse = (reason        )              => ({ok: false, reason});
const chebyshev = (a      , b      ) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const peopleOf = (t                                                 ) => t.youth + t.adults + t.elders;

// Food demand for a population in a season. Winter adds a share for heating and stores.
export function demandOf(people        , season        )         {
  return people + (season === WINTER ? Math.ceil(people / WINTER_EXTRA_DIVISOR) : 0);
}

// A food route can opt into one or two future meals, never beyond local storage capacity.
export function foodReserveTarget(people       ,next       ,following        )       {
  return Math.min(STORAGE_CAP,demandOf(people,next)+(following===undefined?0:demandOf(people,following)));
}

// Tiles within Chebyshev radius 2 of a town's centre, in row-major order.
function territory(world       , geo           , centre      )         {
  const out         = [];
  for (let y = centre.y - 2; y <= centre.y + 2; y++) {
    for (let x = centre.x - 2; x <= centre.x + 2; x++) {
      if (x < 0 || y < 0 || x >= world.width || y >= world.height) continue;
      const t = geo.tile(world, y * world.width + x);
      if (t) out.push(t);
    }
  }
  return out;
}

// What a town's land can yield this season, before labour (integers).
export function potentials(world       , geo           , centreTile        , season        ) {
  const centre = geo.tile(world, centreTile);
  if (!centre) return {food: 0, timber: 0, ore: 0};
  let food = 0, timber = 0, ore = 0;
  for (const t of territory(world, geo, centre)) {
    if (t.terrain === 'plain') food += Math.floor(t.fertility / 20);
    else if (t.terrain === 'hill') {
      food += Math.floor(t.fertility / 40);
      ore += t.orePotential;
    } else if (t.terrain === 'mountain') ore += t.orePotential;
    else if (t.terrain === 'forest') timber += 2;
    if (t.terrain === 'water' && t.waterAccess && chebyshev(t, centre) <= 1) food += 1;
  }
  return {
    food: Math.floor((food * FOOD_PCT[centre.climate][season]) / 100),
    timber: Math.floor((timber * MATERIAL_PCT[season]) / 100),
    ore: Math.floor((ore * MATERIAL_PCT[season]) / 100),
  };
}

/** Ground-only founding comparison using the actual seasonal territory calculation. */
export function settlementYieldRange(world      ,geo          ,tileId       ){
  const tile=geo.tile(world,tileId);
  if(!tile||tile.terrain==='water')return null;
  const seasons=([0,1,2,3]         ).map(s=>potentials(world,geo,tileId,s));
  const range=(key                      )=>{
    const quantities=seasons.map(x=>x[key]);
    return Object.freeze({min:Math.min(...quantities),max:Math.max(...quantities)});
  };
  return Object.freeze({food:range('food'),timber:range('timber'),ore:range('ore')});
}

function materialHarvest(workers       , pot                           ) {
  const timber=Math.min(workers,pot.timber);
  return {timber,ore:Math.min(workers-timber,pot.ore)};
}

/** One explicit production preference: protect this and next meal before gathering useful material stock. */
export function guardedMaterialHarvest(t                                              ,
    pot                           ,season       ,next       ){
  const need=demandOf(peopleOf(t),season)+demandOf(peopleOf(t),next);
  if(t.stocks.food<need)return null;
  const workers=workersOf(t),timber=Math.min(workers,pot.timber,Math.max(0,STORAGE_CAP-t.stocks.timber));
  const ore=Math.min(workers-timber,pot.ore,Math.max(0,STORAGE_CAP-t.stocks.ore));
  return timber>0||ore>0?{timber,ore}:null;
}

// No future ore is assumed. This route supplies one staffed close using destination ore already on hand.
export const materialWorkshopTarget=(t                                     )=>
  Math.min(STORAGE_CAP,Math.floor(workersOf(t)/2),t.stocks.ore);

export function workshopProvisionTerms(state           ,geo          ,id       ){
  const r=state.routes.find(r=>r.id===id&&r.good==='timber'&&r.load==='workshop-stock'&&r.lastShipped===0);
  if(!r)return null;
  const from=state.towns.find(t=>t.id===r.from),to=state.towns.find(t=>t.id===r.to);
  if(!from||!to||from.stocks.timber<WORKSHOP_PROVISION_COST.timber||to.stocks.tools<WORKSHOP_PROVISION_COST.tools||materialWorkshopTarget(to)!==0)return null;
  const season=geo.season(state.turn),next=geo.season(state.turn+1);
  const origin=peopleOf(from),target=peopleOf(to);
  if(!origin||!target||from.stocks.food<demandOf(origin,season)+demandOf(origin,next)||
    to.stocks.food>=demandOf(target,season)+demandOf(target,next))return null;
  return {route:r,from,to,cost:WORKSHOP_PROVISION_COST};
}

/** Local production before any dispatch or market flow; available only in earned workshop guidance. */
function workshopMealAllocation(t     ,landFood       ,season       ,workers       ){
  const labor=t.workbench===true&&workers===1?1:2;
  const meals=demandOf(peopleOf(t),season);
  let runs=Math.max(0,Math.min(Math.floor(workers/labor),t.stocks.timber,t.stocks.ore,STORAGE_CAP-t.stocks.tools));
  while(runs>0&&t.stocks.food+Math.min((workers-runs*labor)*FARM_PER_WORKER,landFood)<meals)runs--;
  return {runs,foodUnits:Math.min((workers-runs*labor)*FARM_PER_WORKER,landFood)};
}
/** Housing-only run; existing surplus workshop jobs never qualify here. */
export function housingWorkshopRuns(t     ,season       ){
  const people=peopleOf(t), next=((season+1)%4)          ;
  if(people<=0||people<t.housing-1||t.housing+TOOL_HOUSING.beds>TOOL_HOUSING.max||
     t.focus==='craft'||t.warnings.includes('hunger')||t.stocks.tools>=TOOL_HOUSING.tools)return 0;
  if(t.stocks.food<demandOf(people,season)+demandOf(people,next))return 0;
  const usual=Math.min(Math.floor(workersOf(t)/2),t.stocks.ore,t.stocks.timber);
  if(t.stocks.timber-usual>=TOOL_HOUSING.timber&&t.stocks.tools+usual>TOOL_HOUSING.tools)return 0;
  const missing=TOOL_HOUSING.tools-t.stocks.tools;
  return Math.min(usual,t.stocks.timber-TOOL_HOUSING.timber)>=missing?missing:0;
}
export function activeCropPotential(state           ,geo          ,tile       ,weatherFrom        ){
  const base=potentials(state.world,geo,tile,geo.season(state.turn));
  const row=geo.tile(state.world,tile)?.y;
  const food=cycleCropLimit(base.food,state.world.seed,state.world.height,state.turn,row,weatherFrom);
  return food===base.food?base:{...base,food};
}
export function ordinaryWorkshopInputs(t     ,limit          ){
  const room=limit?Math.max(0,STORAGE_CAP-t.stocks.tools):STORAGE_CAP;
  return limit?{ore:Math.min(t.stocks.ore,room),timber:Math.min(t.stocks.timber,room)}:t.stocks;
}
function ordinaryWorkbenchReady(t     ,workers       ){
 return t.workbench===true&&workers===1&&t.stocks.ore>=1&&t.stocks.timber>=1&&t.stocks.tools<STORAGE_CAP;
}
function readyWorkshopTurnsToFood(t     ,workers       ,crops       ,enabled          ){
 return enabled&&t.stocks.tools===STORAGE_CAP&&workers>=2&&t.stocks.ore>0&&t.stocks.timber>0
   ?Math.min(workers*FARM_PER_WORKER,crops):0;
}
export function quoteGuildWork(state           ,geo          ,townId       ,weatherFrom        ,headroom=false) {
  const town=state.towns.find(t=>t.id===townId);
  if(!town)return null;
  const season=geo.season(state.turn),workers=workersOf(town),pot=activeCropPotential(state,geo,town.tile,weatherFrom);
  const {timber,ore}=materialHarvest(workers,pot);
  const inputs=ordinaryWorkshopInputs(town,headroom);
  const allocation=town.guardMeals===true?workshopMealAllocation(town,pot.food,season,workers):allocateWorkshopWorkers(workers,inputs.ore,inputs.timber,pot.food,FARM_PER_WORKER);
  const bench=town.guardMeals!==true&&ordinaryWorkbenchReady(town,workers);
  const guarded=guardedMaterialHarvest(town,pot,season,geo.season(state.turn+1));
  return {meals:demandOf(peopleOf(town),season),storedFood:town.stocks.food,guarded,
    farmFood:Math.min(workers*FARM_PER_WORKER,pot.food),timber,ore,mineOre:Math.min(workers,pot.ore),
    tools:bench?1:allocation.runs,craftFood:bench?0:allocation.foodUnits||(town.guardMeals===true?0:readyWorkshopTurnsToFood(town,workers,pot.food,headroom)),mealReserve:town.guardMeals===true};
}

/** Quote one voluntary placement into a staffed regional production vacancy. */
export function corridorRefitTerms(state           ,geo          ,id       ,turn       ,good          ){
  if(turn!==state.turn)return null;
  const r=state.routes.find(r=>r.id===id&&r.good==='tools'&&r.lastShipped===0&&(good==='timber'||r.load==='tools-buffer'));
  if(!r)return null;
  const src=state.towns.find(t=>t.id===r.from),dst=state.towns.find(t=>t.id===r.to);
  if(good==='timber'){
    if(!src||!dst||src.focus!=='materials'||src.health<60||dst.health<60||!peopleOf(src)||!peopleOf(dst)||
       src.stocks.timber<2||src.stocks.ore<1||dst.stocks.timber>=HOUSING_COST_TIMBER||r.cost<=2||
       src.stocks.food<demandOf(peopleOf(src),geo.season(turn))||
       potentials(state.world,geo,src.tile,geo.season(turn)).timber<=0||
       ([0,1,2,3]         ).some(season=>potentials(state.world,geo,dst.tile,season).timber>0))return null;
    return Object.freeze({r,origin:src,timber:2,tools:0,ore:1,good:'timber'         });
  }
  if(!src||!dst||src.focus!=='food'||src.health<60||dst.health<60||!peopleOf(src)||!peopleOf(dst)||
     src.stocks.tools<2||src.stocks.timber<2||dst.stocks.tools<2||r.cost<=2||
     src.stocks.food<demandOf(peopleOf(src),geo.season(turn)))return null;
  return Object.freeze({r,origin:src,timber:2,tools:2,ore:0,good:'food'         });
}
export function placementTerms(state           ,geo          ,from       ,to       ,turn       ){
  if(turn!==state.turn||from===to)return null;
  const a=state.towns.find(t=>t.id===from), b=state.towns.find(t=>t.id===to);
  if(!a||!b||a.adults<3||workersOf(b)!==1||b.focus!=='materials'||b.housing<=peopleOf(b)||a.health<60||b.health<60||
     !state.routes.some(r=>r.capacity>0&&r.lastShipped>0&&((r.from===from&&r.to===to)||(r.to===from&&r.from===to))))return null;
  const route=geo.route(state.world,a.tile,b.tile),season=geo.season(state.turn);
  if(!route||route.cost<1)return null;
  const ground=potentials(state.world,geo,b.tile,season);
  if(ground.timber+ground.ore<2)return null;
  const food=Math.ceil(route.cost/4);
  if(a.stocks.food-food<demandOf(peopleOf(a)-1,season)||b.stocks.food<demandOf(peopleOf(b)+1,season))return null;
  return Object.freeze({a,b,food});
}

function freezeTown(t      )       {
  return Object.freeze({...t, stocks: Object.freeze({...t.stocks}), warnings: Object.freeze([...t.warnings])});
}

// Warnings for the state a player sees: explainable, computed from the same numbers the rules use.
function warnings(towns                 , routes                  , next        )              {
  return towns.map(t => {
    const w            = [];
    if (t.stocks.food < demandOf(peopleOf(t), next)) w.push('hunger');
    if (peopleOf(t) > t.housing) w.push('crowding');
    if (towns.length > 1 && routes.every(r => r.from !== t.id && r.to !== t.id)) w.push('isolated');
    if (KEYS.some(k => t.stocks[k] >= STORAGE_CAP)) w.push('storage-full');
    return w;
  });
}

// One season: production, consumption, health and deaths, aging and births, spoilage, migration, ordered trade.
/** Opt-in, one-season food relay: a committed food road is processed first for this season only; absent, the order is unchanged. */
export function relayProblem(state            , route        )                {
  const r = state.routes.find(x => x.id === route);
  if (!r) return 'Choose an open route.';
  if (r.good !== 'food') return 'The relay carries food only.';
  if (!state.routes.some(x => x.id !== r.id && x.good === 'food' && x.from === r.from)) return 'No other food road competes for this origin.';
  return null;
}
function relayOrder                       (routes              , relay                    )               {
  if (relay === undefined) return routes;
  return [...routes.filter(r => r.id === relay), ...routes.filter(r => r.id !== relay)];
}
export function toolDispatchProblem(state           , id       )             {
  if(!Number.isSafeInteger(id)||id<1)return 'Choose a valid tools road.';
  const r=state.routes.find(r=>r.id===id);
  if(!r||r.good!=='tools')return 'Choose an existing tools road.';
  if(!state.routes.some(x=>x.id<r.id&&x.from===r.from&&x.good==='tools'))
    return 'This tools road has no earlier competitor at its origin.';
  if(![r.from,r.to].every(id=>state.towns.some(t=>t.id===id&&peopleOf(t)>0)))
    return 'Both settlements must be inhabited.';
  return null;
}
function dispatchTools(routes                          ,id                 )                           {
  const chosen=routes.find(r=>r.id===id);
  if(!chosen)return routes;
  const ranked=[chosen,...routes.filter(r=>r.good==='tools'&&r.from===chosen.from&&r.id!==id)];
  let index=0;
  return routes.map(r=>r.good==='tools'&&r.from===chosen.from?ranked[index++] :r);
}
/** A provision road may transport only the real cost of the paired, unbuilt ore lane. */
export function oreRoadTimberTarget(state,geo,route){
  if(route.good!=='timber'||route.load!=='ore-road-timber'||state.routes.some(x=>x.from===route.to&&x.to===route.from))return 0;
  const site=state.towns.find(t=>t.id===route.to), workshop=state.towns.find(t=>t.id===route.from);
  if(!site||!workshop||peopleOf(site)<1||peopleOf(workshop)<1||site.health<60||workshop.health<60||
     ![0,1,2,3].some(season=>potentials(state.world,geo,site.tile,season).ore>0))return 0;
  const reverse=geo.route(state.world,site.tile,workshop.tile);
  return reverse&&reverse.capacity>0&&reverse.cost<=ROUTE_TIMBER_CAP?reverse.cost:0;
}

function advance(state            , geo           , craftJob        , protectedMeals=false, guildShifts=false, geographicMigration=false,clinicRecovery=false, relay         , pairedTown        , toolDispatch        , harvestTown        ,weatherFrom        ,headroom          =false)             {
  const season = geo.season(state.turn);
  const next = geo.season(state.turn + 1);
  const towns             = state.towns.map(t => ({...t, stocks: {...t.stocks}}));
  const produced                 = {...ZERO_STOCK};
  const consumed                 = {...ZERO_STOCK};
  const spoiled                 = {...ZERO_STOCK};
  let births = 0, deaths = 0, migrated = 0;
  const unmet           = towns.map(() => 0);

  // 1. Production by focus; craft turns stock ore and timber into tools; 2. food consumption.
  towns.forEach((t, i) => {
    const pot = activeCropPotential(state,geo,t.tile,weatherFrom);
    const workers = workersOf(t);
    const desired=t.id===craftJob||doesSeasonalCraft(state,t)?'craft':t.focus;
    const guarded=desired==='reserve-work'?guardedMaterialHarvest(t,pot,season,next):null;
    const workFocus=desired==='reserve-work'?(guarded?'materials':'food'):desired;
    if (workFocus === 'food') {
      let farm = Math.min(workers * FARM_PER_WORKER, pot.food);
      const ore=mineForSpareFreight(state,t,workers,pot.food,pot.ore,STORAGE_CAP,FARM_PER_WORKER);
      t.stocks.ore+=ore;produced.ore+=ore;
      if(t.id===harvestTown){t.stocks.tools-=1;consumed.tools+=1;farm+=Math.min(2,workers,pot.food-farm);}
      t.stocks.food += farm;
      produced.food += farm;
    } else if (workFocus === 'materials') {
      const ordinary=guarded??materialHarvest(workers,pot);
      const shift=desired==='materials'&&canReclaimForPaidSupply(state,t,ordinary,pot,season)?1:0;
      const timber=ordinary.timber-shift,ore=ordinary.ore+shift;
      t.stocks.timber += timber;
      t.stocks.ore += ore;
      produced.timber += timber;
      produced.ore += ore;
    } else if(workFocus==='mine'){
      const ore=Math.min(workers,pot.ore);
      t.stocks.ore+=ore;
      produced.ore+=ore;
    } else {
      if(t.id===pairedTown){
        const plan=pairedBatchPlan(desired==='craft'?{...t,focus:'craft'}:t,pot.food,true);
        if(!plan.ok)throw Error(plan.reason);
        t.stocks.food+=plan.farmFood;produced.food+=plan.farmFood;
        t.stocks.ore-=plan.consume.ore;consumed.ore+=plan.consume.ore;
        t.stocks.timber-=plan.consume.timber;consumed.timber+=plan.consume.timber;
        t.stocks.tools+=plan.produce.tools;produced.tools+=plan.produce.tools;
        return;
      }
      const localHousing=t.id===craftJob?housingWorkshopRuns(t,season):0;
      if(localHousing){
        t.stocks.ore-=localHousing;t.stocks.timber-=localHousing;t.stocks.tools+=localHousing;
        consumed.ore+=localHousing;consumed.timber+=localHousing;produced.tools+=localHousing;
        return;
      }
      if(t.guardMeals===true&&t.focus==='craft'&&t.id!==craftJob){
        const {runs,foodUnits:food}=workshopMealAllocation(t,pot.food,season,workers);
        t.stocks.food+=food;produced.food+=food;
        t.stocks.timber-=runs;t.stocks.ore-=runs;t.stocks.tools+=runs;
        consumed.timber+=runs;consumed.ore+=runs;produced.tools+=runs;
        return;
      }
      if(ordinaryWorkbenchReady(t,workers)){
        t.stocks.ore--;t.stocks.timber--;t.stocks.tools++;
        consumed.ore++;consumed.timber++;produced.tools++;
        return;
      }
      const inputs=ordinaryWorkshopInputs(t,headroom);
      const allocation=guildShifts?allocateWorkshopWorkers(workers,inputs.ore,inputs.timber,pot.food,FARM_PER_WORKER):undefined;
      const runs = allocation?.runs??Math.min(Math.floor(workers / 2),inputs.ore,inputs.timber);
      if(allocation){const food=allocation.foodUnits||readyWorkshopTurnsToFood(t,workers,pot.food,headroom);t.stocks.food+=food;produced.food+=food;}
      t.stocks.ore -= runs;
      t.stocks.timber -= runs;
      t.stocks.tools += runs;
      consumed.ore += runs;
      consumed.timber += runs;
      produced.tools += runs;
    }
  });
  const oreTrace=tracingOre()?towns.map((t,i)=>({town:t.id,oreBefore:state.towns[i].stocks.ore,oreAfterWork:t.stocks.ore,toolsBefore:state.towns[i].stocks.tools,toolsAfterWork:t.stocks.tools})):null;
  // The opt-in profile can route already-produced food before meals; capacity is shared.
  const earlyUnits = new Map                ();
  if(protectedMeals){
    const earlyTowns = new Map(towns.map(t => [t.id, t]));
    const dispatch = protectedFoodDispatch(towns.map(t=>({
      id:t.id,food:t.stocks.food,meal:demandOf(peopleOf(t),season),nextReserve:demandOf(peopleOf(t),next),
    })),state.routes.filter(r=>r.good==='food'));
    for(const m of dispatch){
      earlyTowns.get(m.from) .stocks.food -= m.units;
      earlyTowns.get(m.to) .stocks.food += m.units;
      earlyUnits.set(m.route,m.units);
    }
  }
  towns.forEach((t, i) => {
    const demand = demandOf(peopleOf(t), season);
    const eaten = Math.min(t.stocks.food, demand);
    t.stocks.food -= eaten;
    consumed.food += eaten;
    unmet[i] = demand - eaten;
  });

  // 3. Health, crowding and deaths.
  // One commissioned placement. Actual meals already settled; policy never masks hunger or overcrowding.
  let recoveryTown                   ;
  if(clinicRecovery)towns.forEach((t,i)=>{
    const people=peopleOf(t);
    if(unmet[i]!==0||people===0||people>t.housing||t.health>=60)return;
    if(!recoveryTown||t.health<recoveryTown.health||(t.health===recoveryTown.health&&t.id<recoveryTown.id))recoveryTown=t;
  });
  towns.forEach((t, i) => {
    let health = t.health;
    health = unmet[i] === 0 ? Math.min(HEALTH_MAX, health + 5 + (t===recoveryTown?4:0)) : Math.max(0, health - Math.min(30, 5 + 3 * unmet[i]));
    if (peopleOf(t) > t.housing) health = Math.max(0, health - 5);
    let died = 0;
    // Famine takes the most vulnerable first: elders, then youth, and adults (the workforce) last.
    const remove = (n        ) => {
      for (const cohort of ['elders', 'youth', 'adults']         ) {
        const take = Math.min(n, t[cohort]);
        t[cohort] -= take;
        n -= take;
        died += take;
      }
    };
    if (health === 0 && peopleOf(t) > 0) {
      remove(Math.min(peopleOf(t), Math.max(1, Math.ceil(peopleOf(t) / 4))));
      health = HEALTH_FLOOR_RECOVERY;
    }
    if (t.elders > 0 && health < 40) {
      const old = Math.min(t.elders, Math.max(1, Math.floor(t.elders / 3)));
      t.elders -= old;
      died += old;
    }
    deaths += died;
    t.health = health;
  });

  // 4. Aging, then births (health, a food surplus, and housing headroom; at most 3 a season).
  towns.forEach(t => {
    const matured = Math.floor(t.youth / 3);
    t.youth -= matured;
    t.adults += matured;
    const retired = Math.floor(t.adults / 10);
    t.adults -= retired;
    t.elders += retired;
    const headroom = t.housing - peopleOf(t);
    if (t.health >= 60 && headroom > 0 && t.stocks.food >= peopleOf(t)) {
      const born = Math.min(Math.floor(t.adults / 3), headroom, 3);
      t.youth += born;
      births += born;
    }
  });

  // 5. Spoilage above storage is an explicit sink.
  towns.forEach(t => {
    for (const k of KEYS) {
      if (t.stocks[k] > STORAGE_CAP) {
        spoiled[k] += t.stocks[k] - STORAGE_CAP;
        t.stocks[k] = STORAGE_CAP;
      }
    }
  });

  // 6. Migration, world level. A hungry or crowded town with two or more people sends one adult to the first other
  // town (id order) with housing, health, rations for the newcomer, and a walkable route. Stock does not move.
  const migration                =[];
  towns.forEach(src => {
    const shortage=unmet[towns.indexOf(src)]>0,crowding=peopleOf(src)>src.housing;
    if (!(shortage||crowding) || peopleOf(src) < 2 || src.adults < 1) return;
    const eligible=(d         )=>d.id!==src.id&&peopleOf(d)+1<=d.housing&&d.health>=40
      &&d.stocks.food>=demandOf(peopleOf(d)+1,season);
    const dst=geographicMigration
      ? nearestViableDestination(towns.filter(eligible),d=>geo.route(state.world,src.tile,d.tile)?.cost)
      : towns.find(d=>eligible(d)&&geo.route(state.world,src.tile,d.tile)!==undefined);
    if (!dst) return;
    src.adults -= 1;
    dst.adults += 1;
    migrated += 1;
    migration.push({from:src.id,to:dst.id,pressure:shortage?(crowding?'both':'food'):'housing'});
  });

  // 7. Ordered trade. Availability is frozen before any transfer, so stock received this season is not re-sent.
  const index = new Map(towns.map((t, i) => [t.id, i]));
  const reserve = (t      , k          ) => (k === 'food' ? demandOf(peopleOf(t), next) : 0);
  const frozen                   = towns.map(t => {
    const b                 = {...ZERO_STOCK};
    for (const k of KEYS) b[k] = Math.max(0, t.stocks[k] - reserve(t, k));
    return b;
  });
  const committed                   = towns.map(() => ({...ZERO_STOCK}));
  const routes                   = state.routes.map(r => ({...r, lastShipped: earlyUnits.get(r.id) ?? 0}));
  for (const r of dispatchTools(relayOrder(routes, relay),toolDispatch)) {
    const oi = index.get(r.from);
    const di = index.get(r.to);
    if (oi === undefined || di === undefined) continue;
    const origin = towns[oi];
    const dest = towns[di];
    const k = r.good;
    if(r.load==='tools-order'&&(unmet[oi]>0||unmet[di]>0||peopleOf(origin)<=0||peopleOf(dest)<=0||
       origin.housing-peopleOf(origin)<2||(!industrialFieldDestination(state,r)&&
       (dest.housing-peopleOf(dest)>1||dest.stocks.timber<TOOL_HOUSING.timber))))continue;
    const routeFloor=r.load==='tools-surplus'||r.load==='tools-buffer'?TOOL_HOUSING.tools:
      (r.load==='workshop-stock'||r.load==='ore-road-timber')?TOOL_HOUSING.timber:0;
    const destTarget=r.load==='reserve'||r.load==='food-buffer'
      ?foodReserveTarget(peopleOf(dest),next,r.load==='food-buffer'?geo.season(state.turn+2):undefined)
       :(r.load==='tools-buffer'||r.load==='tools-order')?TOOL_HOUSING.tools:r.load==='ore-road-timber'?oreRoadTimberTarget(state,geo,r):r.load==='workshop-stock'?Math.min(materialWorkshopTarget(dest),headroom===2?Math.max(0,STORAGE_CAP-dest.stocks.tools):STORAGE_CAP):STORAGE_CAP;
    const amount = Math.max(0, Math.min(
      r.capacity - r.lastShipped,
      frozen[oi][k] - committed[oi][k] - routeFloor,
      origin.stocks[k] - reserve(origin, k) - routeFloor,
      destTarget - dest.stocks[k],
    ));
    if (amount > 0) {
      origin.stocks[k] -= amount;
      dest.stocks[k] += amount;
      committed[oi][k] += amount;
      r.lastShipped += amount;
    }
  }

  postSpareFreight(state,towns,routes);
  // 8. Warnings and the next state.
  const finalTowns = towns.map(t => freezeTown(t        ));
  const warns = warnings(finalTowns, routes, next);
  const ledger             = Object.freeze({
    produced: Object.freeze({...produced}),
    consumed: Object.freeze({...consumed}),
    spoiled: Object.freeze({...spoiled}),
    births, deaths, migrated,
  });
  attachMigrationMoves(ledger,migration);
  if(oreTrace)attachOreTrace(ledger,oreTrace.map((x,i)=>({...x,mealUnmet:unmet[i]})));
  return Object.freeze({
    ...state,
    turn: state.turn + 1,
    towns: Object.freeze(finalTowns.map((t, i) => freezeTown({...t, warnings: warns[i]}))),
    routes: Object.freeze(routes.map(r => Object.freeze({...r, path: Object.freeze([...r.path])})         )),
    ledger,
  });
}

function found(state            , c                                        , geo           )              {
  if (!Number.isSafeInteger(c.tile) || c.tile < 0 || c.tile >= state.world.width * state.world.height) {
    return refuse('Choose a tile on the map.');
  }
  const tile = geo.tile(state.world, c.tile);
  if (!tile) return refuse('Choose a tile on the map.');
  if (tile.terrain === 'water') return refuse('Towns cannot stand on water.');
  if (!LAND.includes(tile.terrain)) return refuse('Choose land.');
  if (typeof c.name !== 'string') return refuse('Name the town.');
  const name = c.name.trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return refuse(`Names take ${NAME_MIN} to ${NAME_MAX} characters.`);
  if (state.towns.length >= MAX_TOWNS) return refuse('The region has no room for another town.');
  if (state.towns.some(t => t.tile === c.tile)) return refuse('A town already stands here.');
  for (const t of state.towns) {
    const other = geo.tile(state.world, t.tile);
    if (other && chebyshev(tile, other) < FOUNDING_SPACING) return refuse('Found further from other towns.');
  }
  const town       = freezeTown({
    id: state.nextTownId, tile: c.tile, name,
    youth: START_COHORT.youth, adults: START_COHORT.adults, elders: START_COHORT.elders,
    health: START_HEALTH, housing: HOUSING_START, focus: 'food',
    stocks: {...ENDOWMENT}, warnings: [],
  });
  return {ok: true, state: Object.freeze({
    ...state, nextTownId: state.nextTownId + 1, towns: Object.freeze([...state.towns, town]),
  })};
}

// Fail-closed structural checks on an incoming state. Saved states are re-validated before every command.
export function stateProblem(state            )                {
  if (state.version !== DEPTH_VERSION) return 'Unsupported depth version.';
  const w = state.world;
  if (!Number.isSafeInteger(w.width) || !Number.isSafeInteger(w.height) || w.width < 1 || w.height < 1) return 'Invalid map size.';
  if (w.tiles.length !== w.width * w.height) return 'Tile count does not match the map.';
  if (!Number.isSafeInteger(state.turn) || state.turn < 0) return 'Invalid turn.';
  if (state.towns.length > MAX_TOWNS || state.routes.length > MAX_ROUTES) return 'Too many towns or routes.';
  const ids = new Set        ();
  for (const t of state.towns) {
    if (ids.has(t.id)) return 'Duplicate town id.';
    ids.add(t.id);
    if (!Number.isSafeInteger(t.tile) || t.tile < 0 || t.tile >= w.tiles.length) return 'Town tile is off the map.';
    if (w.tiles[t.tile].terrain === 'water') return 'A town stands on water.';
    if (t.name.trim().length < NAME_MIN || t.name.length > NAME_MAX) return 'Town name is out of range.';
    for (const n of [t.youth, t.adults, t.elders, t.housing]) if (!Number.isSafeInteger(n) || n < 0) return 'Malformed population.';
    if (t.housing > HOUSING_MAX) return 'Housing above its maximum.';
    if (!Number.isSafeInteger(t.health) || t.health < 0 || t.health > HEALTH_MAX) return 'Health out of range.';
    if (!FOCUSES.includes(t.focus)) return 'Unknown focus.';
    for (const k of KEYS) if (!Number.isSafeInteger(t.stocks[k]) || t.stocks[k] < 0 || t.stocks[k] > STORAGE_CAP) return 'Stock out of range.';
  }
  const routeIds = new Set        ();
  for (const r of state.routes) {
    if (routeIds.has(r.id)) return 'Duplicate route id.';
    routeIds.add(r.id);
    if (!ids.has(r.from) || !ids.has(r.to) || r.from === r.to) return 'Route endpoints are invalid.';
    if (!KEYS.includes(r.good)) return 'Unknown route good.';
    if (r.load!==undefined&&!routeLoadMatches(r.load,r.good))
      return 'Unknown route loading policy.';
    if (!Number.isSafeInteger(r.capacity) || r.capacity < 1) return 'Route capacity is malformed.';
  }
  const pairs = new Set(state.routes.map(r => `${r.from}>${r.to}`));
  if (pairs.size !== state.routes.length) return 'Duplicate directed route.';
  return null;
}

const townOf = (state            , id        ) => state.towns.find(t => t.id === id);
const replaceTown = (state            , town      )             =>
  Object.freeze({...state, towns: Object.freeze(state.towns.map(t => t.id === town.id ? freezeTown(town) : t))});

export const depthRules             = Object.freeze({
  step(state            , command              , geo           )              {
    try {
      const problem = stateProblem(state);
      if (problem) return refuse(problem);
      switch (command.type) {
        case 'found':
          return found(state, command, geo);
        case 'found-expedition':{
          const plan=command.backer===undefined?planFrontierExpedition(state,geo,command.sponsor,command.tile,command.cargo):jointExpedition(state,geo,command.sponsor,command.backer,command.tile);
          if(!plan)return refuse('Sponsor cannot safely spare the crew or supplies.');
          const draft=found(state,{type:'found',name:command.name,tile:command.tile},geo);
          if(!draft.ok)return draft;
          const towns=draft.state.towns.map(t=>{
            const crew=t.id===plan.sponsorId,invoice=t.id===(plan.backerId??plan.sponsorId);
            if(crew||invoice)return freezeTown({...t,
              ...(crew?{youth:t.youth-plan.crew.youth,adults:t.adults-plan.crew.adults}:{}),
              ...(invoice?{stocks:{...t.stocks,food:t.stocks.food-plan.cargo.food-plan.travelFood,timber:t.stocks.timber-plan.cargo.timber,ore:t.stocks.ore-plan.cargo.ore}}:{})});
            if(t.id===state.nextTownId)return freezeTown({...t,...plan.crew,stocks:plan.cargo});
            return t;
          });
          return {ok:true,state:Object.freeze({...draft.state,towns:Object.freeze(towns)})};
        }
        case 'resettle-town':{
          const plan=planResettlement(state,geo,command.town,command.sponsor);
          if(!plan)return refuse('Need an empty town, storage room, and a funded sponsor.');
          const towns=state.towns.map(t=>{
            if(t.id===plan.sponsorId)return freezeTown({...t,youth:t.youth-plan.crew.youth,adults:t.adults-plan.crew.adults,
              stocks:{...t.stocks,food:t.stocks.food-plan.cargo.food-plan.travelFood,timber:t.stocks.timber-plan.cargo.timber}});
            if(t.id===plan.town)return freezeTown({...t,...plan.crew,health:plan.health,focus:'food',
              stocks:{...t.stocks,food:t.stocks.food+plan.cargo.food,timber:t.stocks.timber+plan.cargo.timber}});
            return t;
          });
          return {ok:true,state:Object.freeze({...state,towns:Object.freeze(towns)})};
        }
        case 'set-focus': {
          const t = townOf(state, command.town);
          if (!t) return refuse('Choose a town.');
          if (!FOCUSES.includes(command.focus)) return refuse('Unknown focus.');
          if (t.focus === command.focus) return refuse('That focus is already set.');
          return {ok: true, state: replaceTown(state, {...t, focus: command.focus})};
        }
        case 'build-housing': {
          const t = townOf(state, command.town);
          if (!t) return refuse('Choose a town.');
          if (t.housing + HOUSING_STEP > HOUSING_MAX) return refuse('Housing is at its maximum.');
          if (t.stocks.timber < HOUSING_COST_TIMBER) return refuse(`Housing costs ${HOUSING_COST_TIMBER} timber.`);
          return {ok: true, state: replaceTown(state, {
            ...t, housing: t.housing + HOUSING_STEP,
            stocks: {...t.stocks, timber: t.stocks.timber - HOUSING_COST_TIMBER},
          })};
        }
        case 'set-workshop-meal-reserve': {
          const t=townOf(state,command.town);
          if(!t||t.focus!=='craft'||Boolean(t.guardMeals)===command.enabled)return refuse('Change meal reserve for one of your Craft towns.');
          const {guardMeals:_,...others}=t;
          return {ok:true,state:replaceTown(state,command.enabled?{...others,guardMeals:true}:others)};
        }
        case 'accept-work-placement': {
          const plan=placementTerms(state,geo,command.from,command.to,command.turn);
          if(!plan)return refuse('This placement needs a one-worker Materials town, an active road, a spare adult, room and meals.');
          const {a,b,food}=plan;
          const source=replaceTown(state,{...a,adults:a.adults-1,stocks:{...a.stocks,food:a.stocks.food-food}});
          return {ok:true,state:replaceTown(source,{...b,adults:b.adults+1})};
        }
        case 'build-workbench': {
          const t=townOf(state,command.town);
          if(!t||t.focus!=='craft'||workersOf(t)!==1||t.workbench===true||t.stocks.ore<1||t.stocks.timber<1)
            return refuse('A workbench needs a one-worker Craft town, 1 ore and 1 timber, and no existing bench.');
          return {ok:true,state:replaceTown(state,{...t,workbench:true,stocks:{...t.stocks,ore:t.stocks.ore-1,timber:t.stocks.timber-1}})};
        }
        case 'build-tool-housing': {
          const town = townOf(state, command.town);
          if (!town) return refuse('Choose a town.');
          if (town.housing + TOOL_HOUSING.beds > HOUSING_MAX) return refuse('Not enough room for a four-bed expansion.');
          if (town.stocks.timber < TOOL_HOUSING.timber || town.stocks.tools < TOOL_HOUSING.tools)
            return refuse('Tool-built housing needs 2 timber and 2 tools.');
          return {ok:true,state:replaceTown(state,{...town,housing:town.housing+TOOL_HOUSING.beds,
            stocks:{...town.stocks,timber:town.stocks.timber-TOOL_HOUSING.timber,tools:town.stocks.tools-TOOL_HOUSING.tools}})};
        }
        case 'open-route': {
          const from = townOf(state, command.from);
          const to = townOf(state, command.to);
          if (!from || !to) return refuse('Choose two towns.');
          if (from.id === to.id) return refuse('A route needs two different towns.');
          if (!KEYS.includes(command.good)) return refuse('Unknown good.');
          if (command.load!==undefined&&!routeLoadMatches(command.load,command.good))
            return refuse('Unknown route loading policy.');
          if(command.load==='ore-road-timber'){
            const target=oreRoadTimberTarget(state,geo,{from:from.id,to:to.id,good:'timber',load:command.load});
            if(target<=to.stocks.timber)return refuse('No unfunded ore road from this site.');
          }
          if (state.routes.some(r => r.from === from.id && r.to === to.id)) return refuse('That route is already open.');
          if (state.routes.length >= MAX_ROUTES) return refuse('The route network is full.');
          const plan = geo.route(state.world, from.tile, to.tile);
          if (!plan) return refuse('No walkable route joins these towns.');
          if (plan.capacity < 1) return refuse('The terrain on this route is closed.');
          if (plan.cost > ROUTE_TIMBER_CAP) return refuse('The route costs too much timber.');
          const beneficiary=command.funding==='beneficiary';
          if(beneficiary!==(command.load==='tools-order')||(beneficiary&&command.good!=='tools'))
            return refuse('Beneficiary funding applies only to a tools-order road.');
          if(beneficiary&&(peopleOf(from)<=0||peopleOf(to)<=0||from.housing-peopleOf(from)<2||
            to.housing-peopleOf(to)>1||to.housing+TOOL_HOUSING.beds>HOUSING_MAX))
            return refuse('A tool order needs a supplier with spare housing and a real construction need.');
          if(beneficiary&&to.stocks.timber<plan.cost+TOOL_HOUSING.timber)
            return refuse('The beneficiary cannot fund the road and keep its construction timber.');
          const sourceCharge=beneficiary?0:command.funding==='joint'?Math.min(plan.cost,from.stocks.timber):plan.cost;
          const destinationCharge=plan.cost-sourceCharge;
          if(sourceCharge>from.stocks.timber)return refuse(`Opening the route costs ${plan.cost} timber at ${from.name}.`);
          if(destinationCharge>to.stocks.timber)return refuse('The two towns cannot cover the road timber together.');
          const route        = Object.freeze({
            id: state.nextRouteId, from: from.id, to: to.id, good: command.good,
            capacity: plan.capacity, path: Object.freeze([...plan.path]), cost: plan.cost, lastShipped: 0,
            ...(command.load?{load:command.load}:{}),
          });
          const charged=replaceTown(state,{...from,stocks:{...from.stocks,timber:from.stocks.timber-sourceCharge}});
          const funded=destinationCharge?replaceTown(charged,{...to,stocks:{...to.stocks,timber:to.stocks.timber-destinationCharge}}):charged;
          return {ok: true, state: Object.freeze({
            ...funded,
            nextRouteId: state.nextRouteId + 1,
            routes: Object.freeze([...state.routes, route]),
          })};
        }
        case 'set-food-road-reserve': {
          const route=state.routes.find(r=>r.id===command.route&&r.good==='food'&&(r.load==='reserve'||r.load==='food-buffer'));
          if(!route)return refuse('Choose an existing reserve food road.');
          if(!routeLoadMatches(command.load,'food'))return refuse('Choose one or two seasons of food reserves.');
          if(command.load===route.load)return refuse('That reserve is already set.');
          const from=townOf(state,route.from),to=townOf(state,route.to);
          if(!from||!to||!peopleOf(from)||!peopleOf(to))return refuse('Both towns must be inhabited.');
          return {ok:true,state:Object.freeze({...state,routes:Object.freeze(state.routes.map(r=>r.id===route.id?
            Object.freeze({...r,load:command.load}):r))})};
        }
        case 'reuse-reserve-road': {
          const route=state.routes.find(r=>r.id===command.route&&r.load==='reserve'&&r.good==='food'&&r.lastShipped===0);
          if(!route)return refuse('Choose an idle reserve food road.');
          const origin=townOf(state,route.from);
          if(!origin||origin.stocks.timber<1)return refuse('Retooling the road needs one timber at the origin.');
          const charged=replaceTown(state,{...origin,stocks:{...origin.stocks,timber:origin.stocks.timber-1}});
          const {load,...path}=route;
          return {ok:true,state:Object.freeze({...charged,routes:Object.freeze(state.routes.map(r=>r.id===route.id?
            Object.freeze({...path,good:'timber'         }):r))})};
        }
        case 'refit-distribution-road': {
          const terms=corridorRefitTerms(state,geo,command.route,command.turn,command.good);
          if(!terms)return refuse('Choose an idle buffered tools road with a farming origin that can fund the refit.');
          const {r,origin,timber,tools,ore,good}=terms;
          const charged=replaceTown(state,{...origin,stocks:{...origin.stocks,timber:origin.stocks.timber-timber,tools:origin.stocks.tools-tools,ore:origin.stocks.ore-ore}});
          const {load,...path}=r;
          const retasked=good==='food'?{...r,good,load:'food-buffer'         }:{...path,good};
          return {ok:true,state:Object.freeze({...charged,routes:Object.freeze(charged.routes.map(x=>x.id===r.id?Object.freeze(retasked):x))})};
        }
        case 'reuse-workshop-road': {
          const fact=workshopProvisionTerms(state,geo,command.route);
          if(!fact)return refuse('Need a proven idle workshop road, a local food reserve and a funded conversion.');
          const {route,from,to,cost}=fact;
          const first=replaceTown(state,{...from,stocks:{...from.stocks,timber:from.stocks.timber-cost.timber}});
          const second=replaceTown(first,{...to,stocks:{...to.stocks,tools:to.stocks.tools-cost.tools}});
          return {ok:true,state:Object.freeze({...second,routes:Object.freeze(second.routes.map(r=>r.id===route.id
            ?Object.freeze({...r,good:'food'         ,load:'food-buffer'         }):r))})};
        }
        case 'close-route': {
          if (!state.routes.some(r => r.id === command.route)) return refuse('Choose an open route.');
          return {ok: true, state: Object.freeze({...state, routes: Object.freeze(state.routes.filter(r => r.id !== command.route))})};
        }
        case 'advance': {
          const relay = (command                    ).relay;
          if (relay !== undefined) {
            const problem = relayProblem(state, relay);
            if (problem) return refuse(problem);
          }
          return {ok: true, state: advance(state, geo, undefined, false, false, false, false, relay)};
        }
        default:
          return refuse('Unknown command.');
      }
    } catch {
      // Fail closed: an unexpected fault returns a refusal and never a partial state.
      return refuse('The rules could not evaluate this state.');
    }
  },
});


// A per-fork production intent; not a town mutation or a new saved command. The caller
// must reserve an ordinary action slot exactly once. No legacy rule calls this factory.
export function singleTickCraftRules(town       )           {
  return singleTickSupplyRules(town,false);
}

export function singleTickSupplyRules(town                 ,protectedMeals        ,guildShifts=false,geographicMigration=false,clinicRecovery=false,pairedTown        ,weatherFrom        ,headroom          =false)           {
  return Object.freeze({step(state           ,command             ,geo          )            {
    if(command.type!=='advance')return depthRules.step(state,command,geo);
    const relayRoute=(command                   ).relay;
    const dispatch=(command                          ).toolDispatch;
    const harvest=(command                         ).harvestTown;
    if(harvest!==undefined){
      const t=townOf(state,harvest),season=geo.season(state.turn);
      const error=stateProblem(state);
      if(error||dispatch!==undefined||relayRoute!==undefined||pairedTown!==undefined||(town!==undefined&&town===harvest))return refuse(error??'Field work requires its own town.');
      if(!t||t.focus!=='food'||t.stocks.tools<1||workersOf(t)<1)return refuse('Choose a working Food town with a stored tool.');
      const pot=activeCropPotential(state,geo,t.tile,weatherFrom).food;
      if(pot<=workersOf(t)*FARM_PER_WORKER)return refuse('Land or weather already limits this farm.');
      // Two disposable domestic phases; neither can commit stock or spending here.
      const base=advance(state,geo,town,protectedMeals,guildShifts,geographicMigration,clinicRecovery,undefined,undefined,undefined,undefined,weatherFrom,headroom);
      const invested=advance(state,geo,town,protectedMeals,guildShifts,geographicMigration,clinicRecovery,undefined,undefined,undefined,harvest,weatherFrom,headroom);
      const stocksBeforeMarket=(s           )=>s.towns.reduce((sum,town)=>sum+town.stocks.food,0);
      const useful=invested.ledger.consumed.food-base.ledger.consumed.food+stocksBeforeMarket(invested)-stocksBeforeMarket(base);
      if(useful<=0)return refuse('All extra food would spoil. Keep the tool for another use.');
      if(town!==undefined&&(
        invested.ledger.produced.tools<1||invested.ledger.consumed.food!==state.towns.reduce((n,t)=>n+demandOf(peopleOf(t),season),0)||
        invested.ledger.deaths>0||!invested.routes.some(r=>r.from===town&&r.to===harvest&&r.good==='tools'&&r.lastShipped>0)
      ))return refuse('Workshop and field work must feed every town and complete an actual tool delivery.');
      return {ok:true,state:invested};
    }
    if(dispatch!==undefined&&pairedTown===undefined){
      const invalid=stateProblem(state)??toolDispatchProblem(state,dispatch);
      if(invalid||relayRoute!==undefined||pairedTown!==undefined||town!==undefined)
        return refuse(invalid??'Tools dispatch requires its own normal close.');
      return {ok:true,state:advance(state,geo,undefined,protectedMeals,guildShifts,geographicMigration,clinicRecovery,undefined,undefined,dispatch,undefined,weatherFrom,headroom)};
    }
    if(relayRoute!==undefined){const problem=relayProblem(state,relayRoute);if(problem)return refuse(problem);}
    if(pairedTown!==undefined){
      const invalid=stateProblem(state);
      if(invalid)return refuse(invalid);
      const target=townOf(state,pairedTown);
      if(!target||!guildShifts||(town!==undefined&&town!==pairedTown))return refuse('Paired Casting needs a selected owned Craft town with Guilds.');
      const plan=pairedBatchPlan(town===pairedTown?{...target,focus:'craft'}:target,activeCropPotential(state,geo,target.tile,weatherFrom).food,true);
      if(!plan.ok)return refuse(plan.reason);
      if(dispatch!==undefined){
        const road=state.routes.find(r=>r.id===dispatch),problem=toolDispatchProblem(state,dispatch);
        if(problem||relayRoute!==undefined||road?.from!==pairedTown)return refuse(problem??'Choose a tools road from the selected casting town.');
        const after=advance(state,geo,town,protectedMeals,guildShifts,geographicMigration,clinicRecovery,undefined,pairedTown,dispatch,undefined,weatherFrom,headroom);
        const meals=state.towns.reduce((total,t)=>total+demandOf(peopleOf(t),geo.season(state.turn)),0);
        if(after.ledger.consumed.food!==meals)return refuse('The combined close would leave meals unserved.');
        if(!after.routes.some(r=>r.id===dispatch&&r.lastShipped>0))return refuse('The selected industrial road would deliver no tools.');
        return {ok:true,state:after};
      }
      return {ok:true,state:advance(state,geo,town,protectedMeals,guildShifts,geographicMigration,clinicRecovery,relayRoute,pairedTown,undefined,undefined,weatherFrom,headroom)};
    }
    if(town===undefined){
      const invalid=stateProblem(state);
      return invalid?refuse(invalid):{ok:true,state:advance(state,geo,undefined,protectedMeals,guildShifts,geographicMigration,clinicRecovery,(command                   ).relay,undefined,undefined,undefined,weatherFrom,headroom)};
    }
    const fact=townOf(state,town);
    if(!fact||stateProblem(state)||fact.focus==='craft'||peopleOf(fact)<=0||fact.warnings.includes('hunger'))
      return refuse('Workshop town is not eligible.');
    const thisSeason=geo.season(state.turn),next=geo.season(state.turn+1);
    const residents=peopleOf(fact);
    const runs=Math.min(Math.floor(workersOf(fact)/2),fact.stocks.ore,fact.stocks.timber);
    const paidOrder=state.turn>=1&&state.routes.some(r=>orderWorkshopRuns(state,fact,r)>0);
    if((fact.stocks.food<demandOf(residents,thisSeason)+demandOf(residents,next)||
       fact.stocks.tools>2||runs<1||fact.stocks.timber-runs<2||fact.stocks.tools+runs<3)&&!housingWorkshopRuns(fact,thisSeason)&&!paidOrder)
      return refuse('Workshop cannot protect reserves and produce a surplus.');
    return {ok:true,state:advance(state,geo,town,protectedMeals,guildShifts,geographicMigration,clinicRecovery,(command                   ).relay,undefined,undefined,undefined,weatherFrom,headroom)};
  }});
}
