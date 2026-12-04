// Opt-in project campaign; no existing mode routes here implicitly.
                                                                 
import {createPriorityIndustrialMarketEngine,MAX_LOCAL_MARKET_BYTES} from './local-market.mjs';
                                                                                                          
import {fundedRoadFriction} from './funded-road-friction.mjs';
import {saveChecksum} from './depth.mjs';
import {requireValid,record} from './validation.mjs';
import {readHousingProjects} from './tool-housing-projects.mjs';
import {applyHousingProjectCommand,createHousingProjectLifecycle} from './housing-project-lifecycle.mjs';
                                                                           
                                                                 

export const HOUSING_PROJECT_MARKET_MAGIC='AEON-HOUSING-PROJECT-MARKET-1\n';
export const WORKSHOP_PROJECT_MARKET_MAGIC='AEON-HOUSING-PROJECT-MARKET-2\n';
const EMPTY=Object.freeze([])                   ;
const MAX_METADATA=512;
export const MAX_HOUSING_PROJECT_MARKET_BYTES=HOUSING_PROJECT_MARKET_MAGIC.length+MAX_METADATA+1+MAX_LOCAL_MARKET_BYTES;
const utf8=new TextEncoder();
                                                                
                                                                
                                                                                  
const world=(market      )=>market.underlying.tradeSeason.rivalEra.era.world;

export function createHousingProjectMarket(industry                    ,workshops=false){
  const magic=workshops?WORKSHOP_PROJECT_MARKET_MAGIC:HOUSING_PROJECT_MARKET_MAGIC;
  return Object.freeze({
    newGame(seed       ,progression            ,model                 ){return open(seed,progression,model);},
    resume(bytes       ,progression            ,model                 ){return open(bytes,progression,model);},
  });

  function open(input              ,progression            ,model                 ){
    let projects=EMPTY;
    let busy=false;
    let cached                   ;
    const observers=new Set                        ();
    const lifecycle=createHousingProjectLifecycle(progression,workshops);
    const {playerRules,rivals,projectToolDemand}=lifecycle;
    const engine=createPriorityIndustrialMarketEngine(industry,fundedRoadFriction,projectToolDemand);
    let port                             ;
    if(typeof input==='number'){
      port=engine.newGame(input,playerRules,rivals,model);
    }else{
      requireValid(typeof input==='string'&&input.startsWith(magic)&&
        input.length<=MAX_HOUSING_PROJECT_MARKET_BYTES,'Unsupported project market save.');
      const split=input.indexOf('\n',magic.length);
      requireValid(split>=0&&split-magic.length<=MAX_METADATA,'Invalid project metadata size.');
      const meta=input.slice(magic.length,split);
      const raw        =JSON.parse(meta);record(raw,['checksum','projects']);
      port=engine.resume(input.slice(split+1),playerRules,rivals,model);
      projects=readHousingProjects(raw.projects,world(port.snapshot()).turn);
      requireValid(checkpoint()===input,'Noncanonical or corrupt project market save.');
    }
    function snapshot()         {
      const market=port.snapshot();
      if(!cached||cached.market!==market||cached.projects!==projects)cached=Object.freeze({market,projects});
      return cached;
    }
    function success(before         )       {
      const state=snapshot();
      if(state!==before)for(const listener of [...observers]){
        try{listener(state);}catch{/* Observers cannot undo a committed project. */}
      }
      return {ok:true,state};
    }
    function checkpoint(){
      const inner=engine.encode(port.snapshot(),playerRules,rivals,model);
      const payload=JSON.stringify(projects);
      const checksum=saveChecksum(utf8.encode(payload+'\n'+inner));
      return magic+JSON.stringify({checksum,projects})+'\n'+inner;
    }
    function submit(command                                 )       {
      if(busy)return {ok:false,reason:'A project transaction is already in progress.'};
      busy=true;
      const previous=snapshot();
      try{
        const before=world(port.snapshot());
        if(command.type==='start-housing-project'||command.type==='cancel-housing-project'){
          projects=applyHousingProjectCommand(projects,before,command);
          return success(previous);
        }
        lifecycle.begin(projects);
        const out=port.submit(command              );
        if(!out.ok)return out;
        const after=world(out.state);
        lifecycle.finishPlayer(before,after,command              );
        projects=lifecycle.pending();
        return success(previous);
      }catch(error){
        return {ok:false,reason:error instanceof Error?error.message:'Project command failed.'};
      }finally{lifecycle.reset();busy=false;}
    }
    return Object.freeze({snapshot,checkpoint,submit,subscribe(listener                       ){
      observers.add(listener);
      return ()=>{observers.delete(listener);};
    },selectTradePreference(value        )       {
      if(busy)return {ok:false,reason:'A project transaction is already in progress.'};
      busy=true;
      const previous=snapshot();
      try{
        const out=port.selectTradePreference(value);
        return out.ok?success(previous):out;
      }finally{busy=false;}
    }});
  }
}
