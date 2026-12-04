// Distinct opt-in replay identity. Normal and V3 market callers retain their ordinary rival rules.
import {createPriorityIndustrialMarketEngine, MAX_LOCAL_MARKET_BYTES, PRIORITY_INDUSTRIAL_MARKET_MAGIC} from './local-market.mjs';
                                                                                                           
                                                      
import {rivalMarketRules} from '../gameplay/rival-market-rules.mjs';
import {fundedRoadFriction} from './funded-road-friction.mjs';
import {requireValid} from './validation.mjs';
export const RIVAL_MARKET_MAGIC='AEON-RIVAL-MARKET-1\n';
export const MAX_RIVAL_MARKET_BYTES=RIVAL_MARKET_MAGIC.length+MAX_LOCAL_MARKET_BYTES;
export const ROADS_RIVAL_MARKET_MAGIC='AEON-RIVAL-MARKET-2\n';
export function createRivalMarketCandidate(demand                    ,roads=false){
  const magic=roads?ROADS_RIVAL_MARKET_MAGIC:RIVAL_MARKET_MAGIC;
  const market=createPriorityIndustrialMarketEngine(demand,roads?fundedRoadFriction:undefined);
  const projectRules=(base            )            =>Object.freeze({...base,
    canApply(state,command){return command.type==='build-tool-housing'?undefined:base.canApply(state,command);},
  });
  return Object.freeze({
    newGame(seed       ,progression            ,model                 ){
      return market.newGame(seed,projectRules(progression),rivalMarketRules,model);
    },
    upgradeV3(save       ,progression            ,model                 ){
      requireValid(typeof save==='string'&&save.startsWith(PRIORITY_INDUSTRIAL_MARKET_MAGIC),'Expected a V3 market save.');
      return roads?market.upgradeV3Market(save,projectRules(progression),rivalMarketRules,model):market.resume(save,projectRules(progression),rivalMarketRules,model);
    },
    upgradeAdaptive(save       ,progression            ,model                 ){
      requireValid(roads&&typeof save==='string'&&save.length<=MAX_RIVAL_MARKET_BYTES&&save.startsWith(RIVAL_MARKET_MAGIC),
        'Expected a bounded adaptive market save.');
      return market.upgradeV3Market(save.slice(RIVAL_MARKET_MAGIC.length),projectRules(progression),rivalMarketRules,model);
    },
    resume(save       ,progression            ,model                 ){
      requireValid(typeof save==='string'&&save.length<=MAX_RIVAL_MARKET_BYTES&&save.startsWith(magic),
        'Expected a bounded rival market save.');
      return market.resume(save.slice(magic.length),projectRules(progression),rivalMarketRules,model);
    },
    encode(state                              ,progression            ,model                 ){
      return magic+market.encode(state,projectRules(progression),rivalMarketRules,model);
    },
  });
}
