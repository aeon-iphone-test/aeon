                                                                 
                                                           
import {laneKey} from '../gameplay/interrealm-trade.mjs';
                                                                
import {favorsFood} from './trade-preference.mjs';
                                                            
import {integer, requireValid} from './validation.mjs';
                                                                            

export const MAX_MARKET_INPUT = 10_000;

                                                                                                                                 
                                                                                    
                                                                                               

/** Inject gameplay/local-market.mts at the explicit market entry, like the era/rival rules. */
                                   
                                                                                                          
                                                                                                
                                                                                                                 
 

                                                                                                             
                                                                                                                        
                                                                                                
                                                                                    
                                                                                                           
                                                                                                 
   

/** Structural seam for gameplay/economic-demand.mts. */
                                      
                                                                                                                       
 

export function industryNeeds(model                     , realm        , town      , potentials                            ) {
  const {id, youth, adults, elders, housing, focus, stocks} = town;
  const {craftCapacity, runs, timberNeed, oreNeed} = model.industryOf({
    realm, town: id, youth, adults, elders, housing, focus, stocks, potentials,
  });
  requireValid(integer(craftCapacity, 0, MAX_MARKET_INPUT) && (focus === 'craft' || craftCapacity === 0) &&
    runs === Math.min(craftCapacity, stocks.ore, stocks.timber) &&
    timberNeed === Math.max(0, craftCapacity - stocks.timber) &&
    oreNeed === Math.max(0, craftCapacity - stocks.ore), 'Invalid craft demand declaration.');
  // Protect inputs for the next staffed run even if the other input is currently missing.
  return {
    wood: Math.min(stocks.timber + timberNeed, craftCapacity),
    ore: Math.min(stocks.ore + oreNeed, craftCapacity),
  };
}

                                                                                         
                                                                                    
                                                                                    
                                                                                       
                                                                                     

                                                  
                     
                                                                                   
                                                                                                              
                                                                                                   
   

                                                                                                                              
                                                                                                                                                                                            
                                                                                                                                                                         

export function affordableUnits(physical        , quote        , spendable        )         {
  requireValid(integer(physical, 1, MAX_MARKET_INPUT) && integer(quote, 25, 400) &&
    integer(spendable, 0, MAX_MARKET_INPUT), 'Invalid executable lot terms.');
  return Math.min(physical, Math.floor(100 * spendable / quote));
}

export function executableCost(units        , quote        )         {
  return Math.ceil(units * quote / 100);
}

                                                               

export function chooseExecutableOffer(offers                        , preference                  = 'balanced') {
  requireValid(offers.length <= 256, 'Executable offer budget exceeded.');
  let winner                         ;
  let preferred                         ;
  function better(candidate             , incumbent              ) {
    const value = candidate.units * candidate.net;
    if (!incumbent) return true;
    const incumbentValue = incumbent.units * incumbent.net;
    return value > incumbentValue || (value === incumbentValue && candidate.id < incumbent.id);
  }
  for (const offer of offers) {
    requireValid(integer(offer.units, 0, offer.physical) && integer(offer.net, 1, 375), 'Invalid executable offer.');
    if (offer.units === 0) continue;
    if (better(offer, winner)) winner = offer;
    const requested = preference==='surplus-exports'?offer.fromRealm===1:
      offer.toRealm===1&&(favorsFood(preference)?offer.good==='food':preference==='materials'&&offer.good!=='food');
    if (requested && better(offer, preferred)) preferred = offer;
  }
  return winner && (winner.fromRealm === 1 || winner.toRealm === 1) && preferred ? preferred : winner;
}

export function evaluateMarketLane(model                  , input                 ) {
  requireValid(integer(input.source.need, 0, MAX_MARKET_INPUT) && integer(input.destination.need, 0, MAX_MARKET_INPUT),
    'Market need exceeds its bound.');
  const score = model.scoreLane(input);
  requireValid(score.key === laneKey({from: input.source, to: input.destination, good: input.source.good}) &&
    score.indicative === true && typeof score.feasible === 'boolean' &&
    integer(score.sourceQuote, 25, 400) && integer(score.destinationQuote, 25, 400) &&
    integer(score.friction, 0, 300) && score.net === score.destinationQuote - score.sourceQuote - score.friction &&
    score.units === input.route.capacity && score.feasible === (score.net > 0) &&
    score.value === (score.feasible ? score.net * score.units : 0), 'Market score disagrees with eligible delivery.');
  return score;
}

export function marketQuote(receiptId        , input                 ,
    score                                           ,roads                  )                        {
  return Object.freeze({receiptId, indicative: true, pathCost: input.route.cost,
    sourceNeed: input.source.need, sourceReserve: input.source.reserve, destinationNeed: input.destination.need,
    sourceQuote: score.sourceQuote, destinationQuote: score.destinationQuote, friction: score.friction,
    net: score.net, indicativeValue: score.value,...(roads?{roads}: {})});
}

export function verifiedRoadPath(value        ,effectiveCost       ,base        )                 {
  const v=value                                  ;
  requireValid(v&&Object.keys(v).length===3&&integer(v.baseCost,2,MAX_MARKET_INPUT)
    &&v.effectiveCost===effectiveCost&&integer(effectiveCost,1,v.baseCost-1)
    &&(base===undefined||base===v.baseCost)&&integer(v.sharedFundedRoadEdges,1,MAX_MARKET_INPUT)
    &&v.baseCost-Math.min(v.sharedFundedRoadEdges,v.baseCost-1)===effectiveCost,'Invalid funded-road quote evidence.');
  return Object.freeze({baseCost:v.baseCost,effectiveCost,sharedFundedRoadEdges:v.sharedFundedRoadEdges});
}
