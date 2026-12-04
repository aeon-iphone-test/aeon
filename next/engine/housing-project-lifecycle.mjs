import {marketHousingIsProvisioned} from './market-housing-safety.mjs';
import {housingWithRealDonor} from './network-housing.mjs';
import {housingProjectSiteProblem} from './tool-housing-projects.mjs';
import {addInSpareOrNoop,fundOrder,orderWorkshopRuns} from './autonomous-tool-order.mjs';
import {housingFoodPlan} from './provisioned-housing.mjs';
import {appendRivalMealRecall} from './rival-meal-recall.mjs';
import {suggestFrontierSponsor} from '../gameplay/polity-frontier-expedition.mjs';
// Shared version-neutral project transaction. Each campaign owns one independent instance.
                                                                             
                                                                          
import {TOOL_HOUSING} from '../depth-contracts.mjs';
import {rivalMarketRules} from '../gameplay/rival-market-rules.mjs';
import {transientForRealm} from '../gameplay/rival-workshop-transient.mjs';
import {housingWorkshopRuns,demandOf,potentials,workersOf,FARM_PER_WORKER} from '../gameplay/depth.mjs';
import {legal} from '../gameplay/polity.mjs';
import {depthGeography} from './depth.mjs';
import {requireValid,record,integer} from './validation.mjs';
import {cancelHousingProject,finishHousingProject,projectToolsTarget,readHousingProjects,startHousingProject} from './tool-housing-projects.mjs';
                                                                 
                                                

                                                                                                                
const find=(w            ,realm       ,id       )=>w.realms.find(r=>r.id===realm)?.state.base.towns.find(t=>t.id===id);
/** Use just the supplied historical records when re-validating a prior receipt. */
export function frozenHousingToolDemand(w            ,projects                ){
  return (realm        ,id       )    =>projectToolsTarget(projects,w,realm,id)===2?2:0;
}
export function applyHousingProjectCommand(projects                ,w            ,command                      )                {
  record(command,['type','town']);
  requireValid(command.type==='start-housing-project'||command.type==='cancel-housing-project','Unknown housing project command.');
  requireValid(integer(command.town,1,10_000),'Invalid project town.');
  return command.type==='start-housing-project'?startHousingProject(projects,w,1,command.town):
    cancelHousingProject(projects,1,command.town);
}

function frontierProposals(w            ,realm    ,hasSurveying        ,ordinary                    )                    {
 const base=w.realms[realm-1] .state.base;
 if(!base.towns.length)return ordinary;
 const plans=hasSurveying?w.claims.filter(c=>c.realm===realm).flatMap(c=>{
  const plan=suggestFrontierSponsor(base,depthGeography,c.tile);
  const command={type:'found-expedition',tile:c.tile,sponsor:plan?.sponsorId??0,name:'Frontier '+c.tile}         ;
  return plan&&legal(w,realm,command)===null?[{plan,command}]:[];
 }).sort((a,b)=>a.plan.routeCost-b.plan.routeCost||a.plan.tile-b.plan.tile):[];
 const seen=new Set        ();
 return ordinary.flatMap(item=>{
  let row=item;
  if(item.command.type==='found'){
   if(!hasSurveying)return [];
   const completion=plans.shift();
   if(completion)row={...item,command:completion.command};
   else {
    const {tile}=item.command;
    if(!suggestFrontierSponsor(base,depthGeography,tile))return [];
    const claim={type:'mark-claim',tile}         ;
    if(legal(w,realm,claim)!==null)return [];
    row={...item,command:claim};
   }
  }
  const key=JSON.stringify(row.command);
  if(seen.has(key))return [];
  seen.add(key);return [row];
 });
}

export function createHousingProjectLifecycle(progression            ,workshops=false,reuseIdleRivalAction=false,conserveFrontier=false,recallMeals=false,rivalHousingFrom        ,emergencyFarmPriorityFrom){
  let draft                          ;
  const finished=new Set        ();
    const playerRules            =Object.freeze({...progression,
      canApply(state,command){
        if(!conserveFrontier&&(command.type==='reuse-reserve-road'||command.type==='set-food-road-reserve'))return 'This Chronicle does not commission reserve roads.';
        if(!conserveFrontier&&command.type==='resettle-town')return 'This Chronicle does not allow resettlement.';
        if(!conserveFrontier&&command.type==='found-expedition')return 'This Chronicle uses its original founding rule.';
        if(conserveFrontier&&command.type==='found'&&state.world.realms[0].state.base.towns.length)
          return 'Use a funded expedition for an additional settlement.';
        return command.type==='build-tool-housing'?undefined:progression.canApply(state,command);
      },
    });
    const adoptRecall=(ordinary                    ,w            ,realm    ,limit       )=>{
      if(!recallMeals||ordinary.length>=limit)return ordinary;
      const base=w.realms[realm-1] .state.base,season=depthGeography.season(w.turn);
      const facts=base.towns.filter(t=>{
        // No claim on food that might be coming from a domestic delivery. Let the ordinary
        // actions and Granary resolve it. State at close, not the forecast, decides consumption.
        return !base.routes.some(r=>r.to===t.id&&r.good==='food')&&
          !ordinary.some(({command:c})=>c.type==='open-route'&&c.good==='food'&&c.to===t.id)&&
          legal(w,realm,{type:'set-focus',town:t.id,focus:'food'})===null;
      }).map(t=>({town:t.id,focus:t.focus,stock:t.stocks.food,
        currentMeal:demandOf(t.youth+t.adults+t.elders,season),
        farmYield:Math.min(workersOf(t)*FARM_PER_WORKER,potentials(base.world,depthGeography,t.tile,season).food)}));
      return appendRivalMealRecall(ordinary,facts,limit);
    };
    const rivals           =Object.freeze({...rivalMarketRules,housingProjectRule:'housing-projects-v1',
      ...(workshops ? {planWorkshop(w            ,realm    ,ordinary                    ,limit       ,progress             ){
        const owned=ordinary.flatMap(({command,motive})=>command.type==='found-expedition'?[command.sponsor,...(command.backer===undefined?[]:[command.backer])]:
          'town' in command&&!(command.type==='set-focus'&&motive==='productive-land')?[command.town]:[]);
        const towns=(w.realms.find(r=>r.id===realm)?.state.base.towns??[]).map(t=>({...t,realm,town:t.id}));
        const season=depthGeography.season(w.turn);
        let proposal                                               =transientForRealm(realm,towns,season,owned,'two-season').candidate;
        let destination                 ;
        if(!proposal&&w.turn>=1&&progress?.technologies.includes('guilds')&&progress.technologies.includes('commons')){
          const base=w.realms[realm-1].state.base;
          for(const route of base.routes.filter(r=>r.load==='tools-order').sort((a,b)=>a.id-b.id)){
            const source=towns.find(t=>t.id===route.from),target=towns.find(t=>t.id===route.to);
            if(!source||owned.includes(source.id)||!target||!projectToolsTarget(draft??[],w,realm,target.id)||
              !orderWorkshopRuns(base,source,route))continue;
            proposal={town:source.id,command:{type:'set-focus',town:source.id,focus:'craft'}};
            break;
          }
        }
        if(!proposal&&draft&&rivalHousingFrom!==undefined&&w.turn>=rivalHousingFrom&&
           progress?.technologies.includes('guilds')&&progress.technologies.includes('commons')){
          const incumbent=draft.find(x=>x.realm===realm);
          const eligible=(t                     )=>!owned.includes(t.town)&&housingWorkshopRuns(t,season)>0;
          const current=towns.find(t=>t.town===incumbent?.town);
          // A funded project and a viable current workshop keep priority, regardless of age.
          const replacement=!incumbent||current&&current.stocks.tools===0&&w.turn-incumbent.opened>=8;
          const target=current&&eligible(current)?current:replacement?towns.find(eligible):undefined;
          if(target){
            destination=target.town;
            proposal={town:target.town,command:{type:'set-focus',town:target.town,focus:'craft'}};
          }
        }
        if(!proposal||legal(w,realm,proposal.command)!==null)return;
        const idx=ordinary.findIndex(p=>p.motive==='productive-land'&&p.command.type==='set-focus'&&p.command.town===proposal.town);
        if(ordinary.some((p,i)=>i!==idx&&'town' in p.command&&p.command.town===proposal.town))return;
        const slot=idx>=0?idx:ordinary.length<limit?ordinary.length:null;
        if(destination!==undefined&&slot!==null){
          requireValid(draft!==undefined,'Rival housing workshop needs a transaction.');
          const existing=draft.find(x=>x.realm===realm);
          if(existing?.town!==destination){
            if(existing)draft=cancelHousingProject(draft,realm,existing.town);
            draft=startHousingProject(draft,w,realm,destination);
          }
        }
        return slot===null?undefined:{town:proposal.town,slot};
      }}:{}),
      completedHousingProject(_w,realm,town){
        // Called by the underlying engine only after the exact existing construction command succeeds.
        requireValid(draft!==undefined&&draft.some(x=>x.realm===realm&&x.town===town),'An unplanned rival housing command was accepted.');
        draft=cancelHousingProject(draft,realm,town);
        finished.add(realm);
      },
      chooseRivalProposals(w,realm,progress,limit,housingOptions){
        const base=rivalMarketRules.chooseRivalProposals(w,realm,progress,limit,emergencyFarmPriorityFrom);
        const ordinary=conserveFrontier?frontierProposals(w,realm,progress.technologies.includes('surveying'),base):base;
        const initialHousing=()                    =>{
          const p=draft?.find(x=>x.realm===realm);
          if(!p||!projectToolsTarget(draft ,w,realm,p.town))return ordinary;
          const town=find(w,realm,p.town);
          if(!town||town.stocks.tools<TOOL_HOUSING.tools)return ordinary;
          const provisioning=housingFoodPlan(w.realms[realm-1].state.base,town);
          if(provisioning&&!provisioning.ok&&!housingWithRealDonor(w.realms[realm-1].state.base,town,housingOptions))return ordinary;
          if(!provisioning&&!marketHousingIsProvisioned(w.realms[realm-1].state.base,town,housingOptions))return ordinary;
          const cmd={type:'build-tool-housing',town:p.town}         ;
          if(legal(w,realm,cmd)!==null)return ordinary;
          const proposal         ={command:cmd,motive:'productive-land'};
          const same=ordinary.findIndex(row=>row.command.type==='set-focus'&&row.command.town===p.town&&row.motive==='productive-land');
          if(ordinary.some((row,i)=>i!==same&&'town' in row.command&&row.command.town===p.town))return ordinary;
          if(same>=0)return ordinary.map((row,i)=>i===same?proposal:row);
          if(reuseIdleRivalAction&&ordinary.length===limit&&!town.warnings.includes('hunger')&&
            town.stocks.food>=demandOf(town.youth+town.adults+town.elders,depthGeography.season(w.turn))){
            // Only the first program command can be known to leave current priorities intact.
            // A real relief, route, claim, research or focus action is never displaced.
            const first=ordinary.findIndex(x=>x.command.type==='set-programs');
            const queued=ordinary[first]?.command,active=w.realms[realm-1] .state.civic.priorities;
            if(queued?.type==='set-programs'&&queued.priorities.length===active.length&&
              queued.priorities.every((p,i)=>p===active[i]))return ordinary.map((row,i)=>i===first?proposal:row);
          }
          return ordinary.length<limit?[...ordinary,proposal]:ordinary;
        };
        const ready=adoptRecall(initialHousing(),w,realm,limit);
        if(w.turn<1||!progress.technologies.includes('guilds')||!progress.technologies.includes('commons')||
          draft?.some(x=>x.realm===realm&&projectToolsTarget(draft,w,realm,x.town)))return ready;
        const command=fundOrder(w,realm,ready);
        return command?addInSpareOrNoop(ready,{command,motive:'productive-land'},limit,w.realms[realm-1].state.civic.priorities):ready;
      },
    });
    function projectToolDemand(w            ){
      requireValid(draft!==undefined,'Project market must run inside a transaction.');
      // Rivals pick a single actually eligible, crowded town in canonical id order.
      for(const realm of [2,3]         ){
        if(finished.has(realm))continue;
        if(w.turn>=1){
          const realmBase=w.realms[realm-1].state.base;
          const accepted=realmBase.routes.find(r=>r.load==='tools-order'&&
            housingProjectSiteProblem(realmBase.towns.find(t=>t.id===r.to))===null);
          const prior=draft.find(x=>x.realm===realm);
          if(accepted&&(!prior||!projectToolsTarget(draft,w,realm,prior.town))){
            if(prior)draft=cancelHousingProject(draft,realm,prior.town);
            draft=startHousingProject(draft,w,realm,accepted.to);
          }
        }
        if(draft.some(p=>p.realm===realm))continue;
        const towns=[...(w.realms.find(r=>r.id===realm)?.state.base.towns??[])].sort((a,b)=>a.id-b.id);
        for(const t of towns){
          const people=t.youth+t.adults+t.elders;
          if(people<=0||people<t.housing-1||t.housing+TOOL_HOUSING.beds>TOOL_HOUSING.max||t.stocks.timber<TOOL_HOUSING.timber)continue;
          draft=startHousingProject(draft,w,realm,t.id);
          break;
        }
      }
      return frozenHousingToolDemand(w,draft);
    }

  return Object.freeze({playerRules,rivals,projectToolDemand,
    begin(projects                ){
      requireValid(draft===undefined,'A project transaction is already active.');
      draft=projects;
    },
    pending(){
      requireValid(draft!==undefined,'No active project transaction.');
      return draft;
    },
    finishPlayer(before            ,after            ,command           ){
      requireValid(draft!==undefined,'No active project transaction.');
      if(command.type==='build-tool-housing')draft=finishHousingProject(draft,before,after,1,command.town);
    },
    reset(){draft=undefined;finished.clear();},
    read:readHousingProjects,
  });
}
