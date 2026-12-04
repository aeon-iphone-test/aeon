// Bounded data and pure lifecycle for a future, separately versioned project market.
// Not wired into a shipped mode. The caller owns authorized commands and committed stock.
import {TOOL_HOUSING} from '../depth-contracts.mjs';
                                                 
                                                                 
import {array,integer,record,requireValid} from './validation.mjs';

                                                                               
                                                      
const MAX_TOWN_ID=10_000;

function town(world            ,realm        ,id       ){
  return world.realms.find(row=>row.id===realm)?.state.base.towns.find(t=>t.id===id);
}

export function housingProjectSiteProblem(t                                                                  ){
  if(!t)return 'missing';
  const people=t.youth+t.adults+t.elders;
  if(people<=0)return 'empty';
  if(t.housing+TOOL_HOUSING.beds>TOOL_HOUSING.max)return 'bed-limit';
  if(people<t.housing-1)return 'spare-beds';
  if(t.stocks.timber<TOOL_HOUSING.timber)return 'timber';
  return null;
}
const eligible=(t               )=>housingProjectSiteProblem(t)===null;

export function readHousingProjects(value        ,turn       )                {
  array(value,3);
  let prior=0;
  return Object.freeze(value.map(item=>{
    record(item,['realm','town','opened']);
    const {realm,town,opened}=item;
    requireValid((realm===1||realm===2||realm===3)&&realm>prior&&integer(town,1,MAX_TOWN_ID)&&integer(opened,0,turn),
      'Invalid or noncanonical housing project.');
    prior=realm;
    return Object.freeze({realm,town,opened});
  }));
}

export function startHousingProject(projects                ,world            ,realm        ,id       )                {
  requireValid((realm===1||realm===2||realm===3)&&integer(id,1,MAX_TOWN_ID)&&eligible(town(world,realm,id)),
    'Housing project is not viable for this realm and town.');
  const previous=projects.find(x=>x.realm===realm);
  if(previous?.town===id)return projects;
  requireValid(!previous,'Cancel the active housing project first.');
  return readHousingProjects([...projects,{realm,town:id,opened:world.turn}].sort((a,b)=>a.realm-b.realm),world.turn);
}

export function cancelHousingProject(projects                ,realm        ,id       )                {
  if(!projects.some(x=>x.realm===realm&&x.town===id))return projects;
  return Object.freeze(projects.filter(x=>x.realm!==realm||x.town!==id));
}

export function projectToolsTarget(projects                ,world            ,realm        ,id       )       {
  return projects.some(x=>x.realm===realm&&x.town===id&&x.opened<=world.turn)&&eligible(town(world,realm,id))?TOOL_HOUSING.tools:0;
}

export function finishHousingProject(projects                ,before            ,after            ,realm        ,id       )                {
  if(!projectToolsTarget(projects,before,realm,id))return projects;
  const from=town(before,realm,id),to=town(after,realm,id);
  if(!from||!to||before.turn!==after.turn||before.seed!==after.seed||to.tile!==from.tile||
    to.housing!==from.housing+TOOL_HOUSING.beds||to.stocks.tools!==from.stocks.tools-TOOL_HOUSING.tools||
    to.stocks.timber!==from.stocks.timber-TOOL_HOUSING.timber||to.stocks.tools<0||to.stocks.timber<0)return projects;
  return cancelHousingProject(projects,realm,id);
}
