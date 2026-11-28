// Season effects of the campaign technologies, applied after the V3 season (which already ran the V2
// economy). Pure integer arithmetic. Each effect is explicit in its ledger so conservation can be audited.
                                                    
                                                                
import {
  GRANARY_CAP,
  GRANARY_FOOD,
  LOGISTICS_REFUND_WOOD,
  LOGISTICS_WOOD_CAP,
  TOOLMAKING_ORE,
  TOOLMAKING_TOOL_CAP,
  TOOLMAKING_WOOD,
} from './balance.mjs';

                                     
                                                                                               
                                                      
                                                       
                                                          
                                                         
   

const has = (state         , t            ) => state.campaign.technologies.includes(t);

export function applySeasonEffects(state         , shipmentOrigins                   )                                         {
  let granaryFood = 0, toolOre = 0, toolWood = 0, toolsMade = 0, logisticsWood = 0;
  const settlements               = state.settlements.map(s => {
    let stock = {...s.stock};
    if (has(state, 'granaries') && s.priority === 'food' && stock.food > 0 && stock.food < GRANARY_CAP) {
      stock = {...stock, food: stock.food + GRANARY_FOOD};
      granaryFood += GRANARY_FOOD;
    }
    if (has(state, 'toolmaking') && s.priority === 'industry' && stock.tools < TOOLMAKING_TOOL_CAP
        && stock.ore >= TOOLMAKING_ORE && stock.wood >= TOOLMAKING_WOOD) {
      stock = {...stock, ore: stock.ore - TOOLMAKING_ORE, wood: stock.wood - TOOLMAKING_WOOD, tools: stock.tools + 1};
      toolOre += TOOLMAKING_ORE;
      toolWood += TOOLMAKING_WOOD;
      toolsMade += 1;
    }
    return Object.freeze({...s, stock: Object.freeze(stock)});
  });
  if (has(state, 'logistics')) {
    // One refund per origin per season, however many roads it feeds; stays within storage.
    const origins = new Set(shipmentOrigins);
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i];
      if (!origins.has(s.id) || s.stock.wood >= LOGISTICS_WOOD_CAP) continue;
      const refund = Math.min(LOGISTICS_REFUND_WOOD, LOGISTICS_WOOD_CAP - s.stock.wood);
      settlements[i] = Object.freeze({...s, stock: Object.freeze({...s.stock, wood: s.stock.wood + refund})});
      logisticsWood += refund;
    }
  }
  return {
    state: Object.freeze({...state, settlements: Object.freeze(settlements)})           ,
    ledger: Object.freeze({granaryFood, toolOre, toolWood, toolsMade, logisticsWood}),
  };
}
