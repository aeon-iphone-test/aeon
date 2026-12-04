import {researchInformation,INFORMATION_NETWORKS} from '../gameplay/information-admission.mjs';
import {industrialOperation} from '../gameplay/industrial-sustained-operation.mjs';
import {scheduleSpareShift} from './existing-spare-shift.mjs';
import {earlyPhysicalDelivery} from './parallel-field-work.mjs';
import {quoteReservedMine,plannedHousingReplenishment,reserveHousingFieldBudget} from './reserved-mine-project.mjs';
import {depthRules} from '../gameplay/depth.mjs';
import {depthGeography} from './depth-geography.mjs';
import {fundProductionGoal} from './research-production-goal.mjs';
import {keepLocalFood} from './ration-risk-focus.mjs';
import {jointFoodRecall} from './joint-food-recall.mjs';
import {fundIndustrialDelivery,planIndustrialDelivery} from './industrial-delivery-planner.mjs';
import {coordinatedFieldWork} from './parallel-field-work.mjs';
import {backhaulQuote,backhaulFunding} from './backhaul-ore.mjs';
import {protectWinterDispatch} from './winter-dispatch.mjs';
import {joinFarmExpedition} from './joint-outpost-policy.mjs';
import {reserveIndustrialRoads} from './industry-roads.mjs';
import {INDUSTRIAL_TECH,payIndustrialResearch} from './rival-industrial-research.mjs';
import {appendRivalLedger,verifiedHousing,validateIndustryCloses,rivalIndustryReadiness} from './rival-industry-ledger.mjs';
import {fieldUseCandidate} from './rival-field-use.mjs';
import {pairedOrderWouldPay} from './rival-paired-orders.mjs';
import {researchFundedRecovery,keepFundedClinic} from './rival-clinic-response.mjs';
import {warningFarmRecall} from './rival-weather-recall.mjs';
import {TRUCE_RENEWAL_TRUST} from '../polity-contracts.mjs';
import {ERA_RULESET, ERA_VERSION, TECHS as ALL_TECHS} from '../era-contracts.mjs';
// Rivals keep their existing choice set: the paired technology is the player's private progression only.
const TECHS = ALL_TECHS.filter(t => t !== 'paired-casting'&&t !== 'freight-scheduling'&&t !== 'field-tools'&&t !== 'workbench-plans'&&t !== 'corridor-charter'&&t !== 'industrial-logistics'&&t !== 'information-networks');
                                                                                                              
                                                                                           
import {achievementsOf, eraOf, eraRules, KNOWLEDGE_MAX, TECH_DATA} from '../gameplay/era.mjs';
import {saveChecksum} from './depth.mjs';
                                                                                           
import {eraEngine, forkEraPort, validateProgress} from './era.mjs';
import {array, integer, record, requireValid} from './validation.mjs';

/** A previous appropriation commissions next season only while its priority remains selected. */
export function granaryDispatchIsCommissioned(tech                      ,priorities                  ,lastFunded                  )        {
  return tech.includes('granaries')&&priorities.includes('granary')&&lastFunded.includes('granary');
}

export const RIVAL_ERA_VERSION = 9         ;
export const RIVAL_ERA_RULESET = 'aeon-rival-eras-information-replay-v2';
export const MAX_RIVAL_SAVE_BYTES = 9 * 1024 * 1024;

                            
                             
                               
                                       
                                   
                                        
                                          
                                                                                                    
                                                  
                                                                                                                                                               
                                                          
                                     
                             
                                                     
                                                                             
                                                                                      
                                                                                                                      
 

                                                           
                                                                                     
                                                                                                                               
                                                                                                   
                                                         
                                                                                                                
                               
                            
                                              
                                                                  
 

const ids = [2, 3]         ;
const format = 'aeon-rival-era';
const utf8 = new TextEncoder();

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

// Reuse the D4 evidence and accounting with the rival in the player role.
function asPlayer(world             , id         )              {
  const swap = (realm         )          => realm === id ? 1 : realm === 1 ? id : realm;
  return {...world, realms: world.realms.map(realm => ({...realm, id: swap(realm.id)})),
    claims: world.claims.map(claim => ({...claim, realm: swap(claim.realm)})),
    relations: world.relations.map(relation => ({...relation, a: swap(relation.a), b: swap(relation.b)}))};
}

function eraView(world             , progress             )           {
  return {version: ERA_VERSION, ruleset: ERA_RULESET, world, progress};
}

const programTech = {granary: 'granaries', clinic: 'guilds', roads: undefined}         ;

function newCapabilityCommand(world             , realm         , command               )                {
  if (command.type !== 'set-programs') return command;
  const existing = world.realms[realm - 1].state.civic.priorities;
  return {...command, priorities: command.priorities.filter(program => !existing.includes(program))};
}

function usedTechnology(command               )                         {
  if (command.type === 'mark-claim') return 'surveying';
  if (command.type === 'set-tax' && command.band === 'high') return 'civil-charter';
  if (command.type === 'set-programs') return command.priorities.map(program => programTech[program]).filter(Boolean).at(-1);
}

function validateResearch(rules            , before             , after             , rival               ,paid,openingWorld,backhaul)                {
  const early = rules.nextRivalResearch(before, after, rival.id, rival.progress);
  let result = rules.rivalClinicFrom!==undefined&&before.turn>=rules.rivalClinicFrom?researchFundedRecovery(early,before,after,rival.id,rival.progress):early;
  record(result, ['progress'], ['learned']);
  validateProgress(result.progress);
  const view = eraView(asPlayer(before, rival.id), rival.progress);
  const observedWorld = asPlayer(after, rival.id);
  const observed = eraRules.observe(view, observedWorld, {type: 'advance'});
  if(before.turn>=1&&!result.learned&&!observed.technologies.includes('paired-casting')&&observed.technologies.includes('commons')&&observed.technologies.includes('guilds')){
    const region=after.realms[rival.id-1].state;
    const meals=rules.protectedMeals===true||granaryDispatchIsCommissioned(observed.technologies,region.civic.priorities,region.civic.report.funded);
    const care=observed.technologies.includes('public-health')&&region.civic.priorities.includes('clinic')&&region.civic.report.funded.includes('clinic');
    const useful=region.base.routes.some(r=>r.load==='tools-order'&&pairedOrderWouldPay(region.base,r.from,{meals,geographic:rules.geographicMigration,care,weatherFrom:rules.weatherFrom,headroom:rules.workshopHeadroomFrom!==undefined&&after.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false}));
    if(useful){
      const purchase=eraRules.research({...view,world:observedWorld,progress:observed},'paired-casting');
      if(purchase.ok)result={progress:purchase.progress,learned:'paired-casting'};
    }
  }
  if(!result.learned&&observed.technologies.includes('paired-casting')&&
      observed.technologies.includes('granaries')&&!observed.technologies.includes('field-tools')){
    const region=after.realms[rival.id-1].state;
    const freight=observed.technologies.includes('freight-scheduling');
    const opening=region.base.routes.some(r=>r.load==='tools-order'&&r.lastShipped>0);
    const meals=rules.protectedMeals===true||granaryDispatchIsCommissioned(observed.technologies,region.civic.priorities,region.civic.report.funded);
    const care=observed.technologies.includes('public-health')&&region.civic.priorities.includes('clinic')&&region.civic.report.funded.includes('clinic');
    if((freight||opening)&&fieldUseCandidate(region.base,{meals,shifts:true,care,geographic:rules.geographicMigration,
      weatherFrom:rules.weatherFrom,headroom:rules.workshopHeadroomFrom!==undefined&&after.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false})){
      const tech=freight?'field-tools':'freight-scheduling';
      const paid=eraRules.research({...view,world:observedWorld,progress:observed},tech);
      if(paid.ok)result={progress:paid.progress,learned:tech};
    }
  }
  if(!result.learned){
    const {base,civic}=after.realms[rival.id-1].state;
    const meals=rules.protectedMeals===true||granaryDispatchIsCommissioned(observed.technologies,civic.priorities,civic.report.funded);
    const care=observed.technologies.includes('public-health')&&civic.priorities.includes('clinic')&&civic.report.funded.includes('clinic');
    const goal=fundProductionGoal({...view,world:observedWorld,progress:observed},{base,civic},
      {meals,shifts:true,care,geographic:rules.geographicMigration,weatherFrom:rules.weatherFrom,
       headroom:rules.workshopHeadroomFrom!==undefined&&after.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false});
    if(goal)result=goal;
  }
  const industryCloses=appendRivalLedger(openingWorld,after,rival,observed,paid,backhaul);
  const activeEra={...view,world:observedWorld,progress:observed};
  let industrialPaid=false;
  if(!result.learned){
    const purchase=payIndustrialResearch(after,rival.id,activeEra,industryCloses);
    if(purchase.ok){
      result={progress:purchase.progress,learned:INDUSTRIAL_TECH};
      industrialPaid=true;
    }
  }
  const hasIndustry=rival.progress.era==='industrial'||rival.progress.era==='information';
  const informationCloses=hasIndustry?[...(rival.informationCloses??[]).slice(-7),(()=>{
    const {base,civic}=after.realms[rival.id-1].state;
    return {...industryCloses.at(-1),industrialActive:true,granary:civic.report.funded.includes('granary'),
      foodHaul:base.routes.filter(x=>x.good==='food').reduce((a,r)=>a+r.lastShipped,0),priorities:[...civic.priorities]};
  })()]:undefined;
  const purchaseInformation=()=> researchInformation({
    snapshot:()=>({world:{era:activeEra}}),
    submit:command=>eraRules.research(activeEra,command.tech),
  }, {type:'research',tech:INFORMATION_NETWORKS,turn:after.turn},informationCloses??[],industrialOperation);
  let informationPaid=false;
  if(!result.learned&&informationCloses?.length===8){
    const purchase=purchaseInformation();
    if(purchase.ok){result={progress:purchase.progress,learned:INFORMATION_NETWORKS};informationPaid=true;}
  }
  const learned = result.learned;
  requireValid(!Object.hasOwn(result, 'learned') || (TECHS.some(tech => tech === learned)||(before.turn>=1&&['paired-casting','freight-scheduling','field-tools'].includes(learned))||(industrialPaid&&learned===INDUSTRIAL_TECH)||(informationPaid&&learned===INFORMATION_NETWORKS)), 'Unknown rival technology.');
  let expected = observed;
  if (learned !== undefined) {
    const research = learned===INDUSTRIAL_TECH?payIndustrialResearch(after,rival.id,activeEra,industryCloses):learned===INFORMATION_NETWORKS?purchaseInformation():eraRules.research(activeEra,learned);
    requireValid(research.ok, 'Rival research lacks knowledge or prerequisites.');
    expected = research.progress;
  }
  const next = {...result.progress,objective:expected.objective};
  requireValid(next.knowledge === expected.knowledge && next.era === expected.era &&
    next.technologies.length === expected.technologies.length && next.technologies.every(tech => expected.technologies.includes(tech)) &&
    next.achievements.length === expected.achievements.length && next.achievements.every(item => expected.achievements.includes(item)) &&
    next.objective === expected.objective,
    'Rival progress differs from observed evidence or exact research accounting.');
  return {...rival, industryCloses, ...(informationCloses?{informationCloses}:{}),progress: next, lastResearch: learned ? {tech: learned, turn: after.turn} : rival.lastResearch};
}

function validateRivals(value         , origin        , world             )                                            {
  const turn = world.turn;
  array(value, ids.length);
  requireValid(value.length === ids.length && Object.getPrototypeOf(value) === Array.prototype, 'Expected two rivals.');
  for (const [index, rival] of value.entries()) {
    record(rival, ['id', 'progress', 'lastResearch', 'lastUse','industryCloses'],['informationCloses']);
    if(rival.informationCloses!==undefined){
      requireValid(['industrial','information'].includes(rival.progress.era),'Unexpected rival Information rows.');
      array(rival.informationCloses,8);
      requireValid(rival.informationCloses.length>=1,'Missing rival final operation row.');
      const closes=rival.informationCloses.map(entry=>{
        record(entry,[...Object.keys(rival.industryCloses.at(-1)),'industrialActive','granary','foodHaul','priorities']);
        const {industrialActive,granary,foodHaul,priorities,...row}=entry;
        requireValid(industrialActive===true&&typeof granary==='boolean'&&integer(foodHaul,0,999999)&&
          Array.isArray(priorities)&&priorities.length<=3&&new Set(priorities).size===priorities.length&&priorities.every(x=>['roads','granary','clinic'].includes(x)),'Invalid rival public services evidence.');
        return row;
      });
      for(let i=0;i<closes.length;i+=4){const block=closes.slice(i,i+4);
        const first=turn-closes.length+1+i;
        validateIndustryCloses(block,first-1,first+block.length-1,rival.id,world.seed);}
      const overlap=Math.min(closes.length,rival.industryCloses.length);
      requireValid(canonical(closes.slice(-overlap))===canonical(rival.industryCloses.slice(-overlap)),
        'Rival Information history differs from committed industrial closes.');
      const current=rival.informationCloses.at(-1),{base,civic}=world.realms[rival.id-1].state;
      requireValid(current.granary===civic.report.funded.includes('granary')&&
        current.foodHaul===base.routes.filter(x=>x.good==='food').reduce((a,x)=>a+x.lastShipped,0)&&
        canonical(current.priorities)===canonical(civic.priorities),'Rival Information public services evidence disagrees.');
    }else if(['industrial','information'].includes(rival.progress.era)){
      requireValid(rival.progress.era==='industrial'&&rival.lastResearch?.tech==='industrial-logistics'&&
        rival.lastResearch.turn===turn,'Missing restored rival Information history.');
    }
    validateIndustryCloses(rival.industryCloses,origin,turn,rival.id,world.seed);
    requireValid(rival.id === ids[index], 'Invalid rival identity.');
    validateProgress(rival.progress);
    const {progress, lastResearch, lastUse} = rival;
    requireValid(progress.knowledge <= KNOWLEDGE_MAX && progress.era === eraOf(progress.technologies), 'Invalid rival knowledge or era.');
    for (const tech of progress.technologies) {
      const requirements = TECH_DATA[tech];
      requireValid((requirements.achievementsAny.length === 0 ||
        requirements.achievementsAny.some(item => progress.achievements.includes(item))) &&
        requirements.achievementsAll.every(item => progress.achievements.includes(item)), 'Missing rival achievement prerequisite.');
    }
    for (const [marker, keys] of [[lastResearch, ['tech', 'turn']], [lastUse, ['tech', 'turn', 'command']]]         ) {
      if (marker === null) continue;
      record(marker, keys);
      const {tech, turn: marked} = marker;
      requireValid(progress.technologies.some(owned => owned === tech) && integer(marked, origin + 1, turn),
        'Invalid rival chronology.');
    }
    requireValid((lastResearch === null) === (progress.technologies.length === 0), 'Missing rival research marker.');
    if (lastUse !== null) {
      record(lastUse, ['tech', 'turn', 'command']);
      requireValid((lastUse.command==='advance-paired-casting'&&lastUse.tech==='paired-casting'&&lastUse.turn>1)||
        (lastUse.command==='advance-tool-harvest'&&lastUse.tech==='field-tools'&&lastUse.turn>1)||
        (lastUse.command==='advance-paired-dispatch'&&lastUse.tech==='industrial-logistics'&&lastUse.turn>1)||
        (lastUse.command === 'mark-claim' && lastUse.tech === 'surveying') ||
        (lastUse.command === 'set-tax' && lastUse.tech === 'civil-charter') ||
        (lastUse.command === 'set-programs' && (lastUse.tech === 'guilds' || lastUse.tech === 'granaries')),
        'Invalid rival capability marker.');
      if (lastResearch !== null) {
        record(lastResearch, ['tech', 'turn']);
        requireValid(lastResearch.tech !== lastUse.tech || Number(lastResearch.turn) < Number(lastUse.turn),
          'Capability was recorded before its research took effect.');
      }
    }
    if (origin === turn) {
      const own = asPlayer(world, ids[index]);
      const facts = achievementsOf(own, own);
      requireValid(progress.knowledge === 0 && progress.technologies.length === 0 &&
        facts.length === progress.achievements.length && facts.every(item => progress.achievements.includes(item)),
        'An upgraded rival must start with observed facts and no knowledge or technology.');
    }
  }
}

function state(era          , originTurn        , rivals                          )                {
  return Object.freeze({version: RIVAL_ERA_VERSION, ruleset: RIVAL_ERA_RULESET, era, originTurn, rivals: copy(rivals)});
}

function initial(era          )                {
  const world = era.world;
  const rivals = ids.map(id => {
    const own = asPlayer(world, id);
    return {id, industryCloses:[], progress: {knowledge: 0, era: 'foundations'         , technologies: [],
      achievements: achievementsOf(own, own), objective: 'ongoing'         }, lastResearch: null, lastUse: null};
  });
  return state(era, world.turn, rivals);
}

const rivalForks = new WeakMap                                                                                                                                                                       ();

export function forkRivalEraPort(source              , settle                  ,
    opening                                   )               {
  const fork = rivalForks.get(source);
  requireValid(fork, 'Expected an engine-owned rival era port.');
  return fork(settle, opening);
}

export function forkRivalEraBatchPort(source             ,batch                      ,
    opening                                  , renewal      ,pairedTown        )             {
  const fork=rivalForks.get(source);
  requireValid(fork&&typeof batch==='function','Expected an engine-owned rival era batch.');
  return fork(undefined,opening,batch,renewal,pairedTown);
}

function port(era         , current               , rules            , settleSeason                   ,
    fiscalOpening                                   ,settleSeasonBatch                       ,renewal      ,pairedTown        )               {
  requireValid(typeof rules?.nextRivalResearch === 'function' && typeof rules.gateRivalCommand === 'function' &&
    typeof rules.chooseRivalProposals === 'function', 'Expected rival progression hooks.');
  const observers = new Set                                   ();
  let busy = false;
  const handle               = Object.freeze({
    snapshot: () => current,
    submit(command            )                 {
      if (busy) return Object.freeze({ok: false, reason: 'A command is already in progress.'});
      busy = true;
      try {
        const before = current;
        requireValid(pairedTown===undefined||(command.type==='advance'&&integer(pairedTown,1,10_000)&&rules.guildShifts&&
          before.era.progress.technologies.includes('paired-casting')), 'Research Paired Casting before selecting a town.');
        const rival = (id         ) => before.rivals[id - 2];
        const uses = new Map              ();
        const followFreight=(id,w)=>rival(id).industryCloses.some(r=>
          r.roads&&r.oreFreight.some(x=>x.units===2&&r.liveExtraction.some(m=>m.town===x.from&&m.units>=2)&&
            (r.turn>=w.turn-1||r.turn>=w.turn-2&&w.realms[id-1].state.base.routes.some(q=>q.good==='ore'&&q.from===x.from&&q.to===x.to))));
        const nativeOptions=(world,id)=>{
          const {civic}=world.realms[id-1].state;
          const have=rival(id).progress.technologies;
          return {meals:rules.protectedMeals===true||granaryDispatchIsCommissioned(have,civic.priorities,civic.report.funded),
            shifts:true,geographic:rules.geographicMigration,
            care:have.includes('public-health')&&civic.priorities.includes('clinic')&&civic.report.funded.includes('clinic'),
            weatherFrom:rules.weatherFrom,
            headroom:rules.workshopHeadroomFrom!==undefined&&world.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false};
        };
        const housing=new Map([[2,[]],[3,[]]]),industrialOpening=new Map(),backhauls=new Map(),directMines=new Map(),seasonalWorkshops=new Map();
        if(renewal){
          const rel=before.era.world.relations.find(r=>r.a===2&&r.b===3);
          requireValid(command.type==='advance'&&rel?.stance==='truce'&&rel.until===before.era.world.turn+1&&
            rel.trust>=TRUCE_RENEWAL_TRUST&&before.rivals.every(r=>r.progress.technologies.includes('civil-charter')),
            'Rival renewal requires two Charters and a legal expiring truce.');
        }
        const draft = forkEraPort(era, {
          settleSeason,
          settleSeasonBatch,
          ...(pairedTown===undefined?{}:{pairedTown}),
          fiscalOpening,
          workshopHeadroom:rules.workshopHeadroomFrom!==undefined&&before.era.world.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false,
          ...(rules.weatherFrom===undefined?{}:{weatherFrom:rules.weatherFrom}),
          planWorkshop:rules.planWorkshop?(world,id,queue,limit)=>{
            const ordinary=rules.planWorkshop(world,id,queue,limit,rival(id).progress);
            if(ordinary)return ordinary;
            const seasonal=seasonalWorkshops.get(id);
            if(seasonal!==undefined&&queue.length<limit)return {town:seasonal.town,slot:queue.length,seasonal:seasonal.route};
            if(!followFreight(id,world))return;
            const {base}=world.realms[id-1].state,o=nativeOptions(world,id);
            const house=queue.find(p=>p.command.type==='build-tool-housing');
            const home=house&&depthRules.step(base,house.command,depthGeography);
            const plan=home?.ok?plannedHousingReplenishment(home.state,house.command.town,o):coordinatedFieldWork(base,o);
            if(!plan)return;
            const slot=queue.findIndex(p=>p.motive==='productive-land'&&p.command.type==='set-focus'&&p.command.town===plan.shop);
            if(queue.some((p,i)=>i!==slot&&p.command.town===plan.shop))return;
            return slot>=0?{town:plan.shop,slot}:queue.length<limit?{town:plan.shop,slot:queue.length}:undefined;
          }:undefined,
          ...(rules.geographicMigration?{geographicMigration:true         }:{}),
          clinicRecovery(world            ,id        ){
            const p=id===1?before.era.progress:rival(id).progress;
            if(!p.technologies.includes('public-health'))return false;
            const civic=world.realms.find(r=>r.id===id)?.state.civic;
            return !!civic&&civic.priorities.includes('clinic')&&civic.report.funded.includes('clinic');
          },
          ...(rules.guildShifts?{guildShifts(id        ){
            const p=id===1?before.era.progress:rival(id).progress;
            return p.technologies.includes('guilds')&&p.technologies.includes('commons');
          }}:{}),
          ...(rules.protectedMeals ? {protectedMeals(world            ,id        ){
            if(rules.protectedMeals===true)return true;
            const progress=id===1?before.era.progress:rival(id).progress;
            const civic=world.realms.find(r=>r.id===id)?.state.civic;
            return !!civic&&granaryDispatchIsCommissioned(progress.technologies,civic.priorities,civic.report.funded);
          }} : {}),
          industrialDelivery(world,id,town,opts){
            if(!rival(id).progress.technologies.includes('industrial-logistics'))return;
            const {base,civic}=world.realms[id-1].state;
            if(civic.priorities.includes('roads'))return planIndustrialDelivery(base,opts,town);
          },
          usedIndustrialDelivery(id,turn){uses.set(id,{tech:'industrial-logistics',turn,command:'advance-paired-dispatch'});},
          preferPaired(world,id,town,opts){
            if(world.turn<1||!rival(id).progress.technologies.includes('paired-casting'))return false;
            return pairedOrderWouldPay(world.realms[id-1].state.base,town,opts);
          },
          usedPaired(id,turn){uses.set(id,{tech:'paired-casting',turn,command:'advance-paired-casting'});},
          preferHarvest(world,id,opts,workshop){
            if(workshop!==undefined){
              if(!followFreight(id,world))return;
              return coordinatedFieldWork(world.realms[id-1].state.base,opts,workshop)?.farmPlan;
            }
            if(!rival(id).progress.technologies.includes('field-tools'))return;
            return fieldUseCandidate(world.realms[id-1].state.base,opts);
          },
          usedHarvest(id,turn){uses.set(id,{tech:'field-tools',turn,command:'advance-tool-harvest'});},
          postedBackhaul(id,plan){
            requireValid(!backhauls.has(id)&&plan.posted,'Expected one completed, funded backhaul.');
            backhauls.set(id,{from:plan.from,to:plan.to,units:plan.units});
          },
          directMine(world,id){
            const p=directMines.get(id);
            if(!p)return;
            const {base,civic}=world.realms[id-1].state;
            if(civic.priorities.includes('roads')&&base.routes.some(r=>r.id===p.road&&r.good==='ore'&&r.from===p.from&&r.to===p.to)&&
               base.routes.some(r=>r.id===p.backupRoad&&r.good==='food'&&r.from===p.backupFrom&&r.to===p.from))return p;
          },
          replenishHouse(world,id,opts,workshop){
            if(!rival(id).progress.technologies.includes('field-tools')||!followFreight(id,world))return;
            const {base,civic}=world.realms[id-1].state;
            if(!civic.priorities.includes('roads'))return;
            const houses=housing.get(id)??[];
            for(const dest of houses){
              const p=plannedHousingReplenishment(base,dest,opts);
              if(p&&p.shop===workshop)return p;
            }
          },
          backhaul(world,id,opts){
            const {progress}=rival(id);
            if(!progress.technologies.includes('field-tools')||!progress.technologies.includes('freight-scheduling'))return;
            const {base,civic}=world.realms[id-1].state;
            if(civic.priorities.includes('roads'))return backhaulQuote(base,opts);
          },
          choose: (world,id,limit) => {
            const ordinary=rules.chooseRivalProposals(world,id,rival(id).progress,limit,{
              shifts:rival(id).progress.technologies.includes('guilds')&&rival(id).progress.technologies.includes('commons'),
              geographic:rules.geographicMigration,care:false,weatherFrom:rules.weatherFrom,
              headroom:rules.workshopHeadroomFrom!==undefined&&world.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false});
            const chosen=rules.rivalClinicFrom!==undefined&&world.turn>=rules.rivalClinicFrom?keepFundedClinic(world,id,rival(id).progress,ordinary):ordinary;
            const retained=renewal&&id===2?chosen:warningFarmRecall(world,id,chosen,limit,rules.rivalWeatherRecall?rules.weatherFrom:undefined);
            const normal=renewal&&id===2?retained:reserveIndustrialRoads(world,rival(id),retained,limit);
            if(!renewal||id!==2){const options={
              meals:rules.protectedMeals===true||granaryDispatchIsCommissioned(rival(id).progress.technologies,
                world.realms[id-1].state.civic.priorities,world.realms[id-1].state.civic.report.funded),
              shifts:true,geographic:rules.geographicMigration,care:false,weatherFrom:rules.weatherFrom,
              headroom:rules.workshopHeadroomFrom!==undefined&&world.turn>=rules.workshopHeadroomFrom?(rules.workshopStockHeadroom?2:true):false};
              const relieved=protectWinterDispatch(world,rival(id),normal,limit,options);
              const joint=jointFoodRecall(world,id,relieved,limit,options);
              if(joint!==relieved)return joint;
              const coordinated=keepLocalFood(world,id,relieved,limit,options);
              if(coordinated!==normal||relieved!==normal)return coordinated;
              const expanded=joinFarmExpedition(world,rival(id),normal,limit,options);
              if(expanded!==normal||!rival(id).progress.technologies.includes('field-tools'))return expanded;
              if(rival(id).progress.technologies.includes('industrial-logistics')){
                const paid=fundIndustrialDelivery(world,id,expanded,limit,nativeOptions(world,id));
                if(paid!==expanded)return paid;
              }
              if(rules.existingSpareShiftFrom!==undefined&&world.turn>=rules.existingSpareShiftFrom){
                const spare=scheduleSpareShift(world,rival(id),expanded,limit,nativeOptions(world,id));
                if(spare){if(spare.plan)directMines.set(id,spare.plan);if(spare.workshop!==undefined)seasonalWorkshops.set(id,spare.workshop);return spare.queue;}
              }
              if(followFreight(id,world)){
                let q=expanded;
                const active=world.realms[id-1].state.base;
                const direct=rival(id).industryCloses.some(r=>r.turn>=world.turn-2&&r.oreFreight.some(x=>
                  active.routes.some(y=>y.good==='ore'&&y.from===x.from&&y.to===x.to)));
                if(direct&&q.length>=limit){
                  const paid=earlyPhysicalDelivery(active,options),i=q.findLastIndex(x=>x.command.type==='mark-claim');
                  if(paid&&i>=0)q=q.filter((_x,j)=>i!==j);
                }
                const reserved=reserveHousingFieldBudget(world,id,q,limit,options);
                if(reserved!==q)return reserved;
                if(q!==expanded)return backhaulFunding(world,id,q,limit,options,true);
              }
              if(!rival(id).progress.technologies.includes('industrial-logistics')){
                const bundle=quoteReservedMine(world,id,expanded,limit,options);
                if(bundle){directMines.set(id,bundle.plan);return bundle.queue;}
              }
              return backhaulFunding(world,id,expanded,limit,options,followFreight(id,world));
            }
            const item={command:{type:'renew-truce',realm:3},motive:'keep-commitment'}         ;
            return [item,...normal].slice(0,limit);
          },
          gate(world, id, step) {
            const pending = newCapabilityCommand(world, id, step);
            const progress = rival(id).progress;
            const custom = rules.gateRivalCommand(progress, copy(pending));
            requireValid(custom === undefined || (typeof custom === 'string' && custom.trim() &&
              custom.length <= 1024), 'Invalid rival capability refusal.');
            if(rules.housingProjectRule==='housing-projects-v1'&&pending.type==='build-tool-housing')return custom;
            return eraRules.canApply(eraView(world, progress), pending) ?? custom;
          },
          beforeIndustrialClose(world,id){industrialOpening.set(id,world);},
          paidIndustrialHousing(before,after,id,town){
            const paid=verifiedHousing(before,after,id,town);
            const rows=housing.get(id);
            requireValid(rows&&!rows.includes(paid),'Rival housing already recorded for this close.');
            rows.push(paid);
          },
          accepted(world, id, step, turn) {
            if(rules.housingProjectRule==='housing-projects-v1'&&step.type==='build-tool-housing'){
              rules.completedHousingProject?.(world,id,step.town);
            }
            const tech = usedTechnology(newCapabilityCommand(world, id, step));
            if (!tech) return;
            requireValid(step.type === 'mark-claim' || step.type === 'set-programs' || step.type === 'set-tax', 'Unexpected capability.');
            uses.set(id, {tech, turn, command: step.type});
          },
        });
        const result = draft.submit(command);
        if (!result.ok) return result;
        const advanced = result.state.world.turn !== before.era.world.turn;
        const rivals = advanced ? before.rivals.map(prior => validateResearch(rules, before.era.world, result.state.world,
          {...prior, lastUse: uses.get(prior.id) ?? prior.lastUse},housing.get(prior.id),industrialOpening.get(prior.id),backhauls.get(prior.id))) : before.rivals;
        validateRivals(rivals, before.originTurn, result.state.world);
        const committed = state(result.state, before.originTurn, rivals);
        era = draft;
        current = committed;
        for (const observer of [...observers]) {
          try { observer(committed); } catch { /* The committed snapshot remains final. */ }
        }
        return Object.freeze({ok: true, state: committed});
      } catch (error) {
        const detail = error instanceof Error ? error.message.slice(0, 1024) : 'Hook failed.';
        return Object.freeze({ok: false, reason: 'Rival progression at turn ' + current.era.world.turn + ': ' + detail});
      } finally {
        busy = false;
      }
    },
    subscribe(observer                                   ) {
      observers.add(observer);
      return () => { observers.delete(observer); };
    },
  });
  rivalForks.set(handle, (settle, opening, batch,renewal,pairedTown) => port(era, current, rules, settle, opening, batch,renewal,pairedTown));
  return handle;
}

function pack(era        , originTurn        , rivals                          )         {
  const payload = canonical({format, version: RIVAL_ERA_VERSION, ruleset: RIVAL_ERA_RULESET, era, originTurn, rivals});
  const bytes = utf8.encode(payload);
  const header = '{"checksum":"' + saveChecksum(bytes) + '",';
  requireValid(bytes.byteLength + header.length - 1 <= MAX_RIVAL_SAVE_BYTES, 'Rival save exceeds 9 MiB.');
  return header + payload.slice(1);
}

/** UI-facing projection, with no mutable simulation or policy data. */
export function rivalSummaries(snapshot               ) {
  return freeze(snapshot.rivals.map(rival => ({id: rival.id, name: snapshot.era.world.realms[rival.id - 1].name,
    era: rival.progress.era, technologies: rival.progress.technologies, lastResearch: rival.lastResearch, lastUse: rival.lastUse, industrialBlock:rivalIndustryReadiness(snapshot.era.world,rival)})));
}

export const rivalEraEngine = Object.freeze({
  newGame(seed        , progression             , rules            )               {
    const era = eraEngine.newGame(seed, progression);
    return port(era, initial(era.snapshot()), rules);
  },
  upgrade(bytes        , progression             , rules            )               {
    const era = eraEngine.resume(bytes, progression);
    return port(era, initial(era.snapshot()), rules);
  },
  resume(bytes        , progression             , rules            )               {
    requireValid(typeof bytes === 'string' && bytes.length <= MAX_RIVAL_SAVE_BYTES &&
      utf8.encode(bytes).byteLength <= MAX_RIVAL_SAVE_BYTES, 'Rival save exceeds 9 MiB.');
    const envelope = JSON.parse(bytes)           ;
    record(envelope, ['checksum', 'format', 'version', 'ruleset', 'era', 'originTurn', 'rivals']);
    const {era: text, originTurn, rivals} = envelope;
    requireValid(envelope.format === format && envelope.version === RIVAL_ERA_VERSION &&
      envelope.ruleset === RIVAL_ERA_RULESET && typeof text === 'string' && integer(originTurn), 'Unsupported rival save or ruleset.');
    const era = eraEngine.resume(text, progression);
    requireValid(originTurn <= era.snapshot().world.turn, 'Invalid upgrade turn.');
    validateRivals(rivals, originTurn, era.snapshot().world);
    requireValid(pack(text, originTurn, rivals) === bytes, 'Rival save is noncanonical or its checksum does not match.');
    return port(era, state(era.snapshot(), originTurn, rivals), rules);
  },
  encode(value               )         {
    record(value, ['version', 'ruleset', 'era', 'originTurn', 'rivals']);
    requireValid(value.version === RIVAL_ERA_VERSION && value.ruleset === RIVAL_ERA_RULESET &&
      integer(value.originTurn, 0, value.era.world.turn), 'Invalid rival state or ruleset.');
    validateRivals(value.rivals, value.originTurn, value.era.world);
    return pack(eraEngine.encode(value.era), value.originTurn, value.rivals);
  },
});
