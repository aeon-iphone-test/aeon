/** Read-only quote using the same path, cost and source stock as a real Open Route command. */
                                                       
import {depthGeography} from '../engine/depth-geography.mjs';
import {FOUNDING_SPACING,MAX_ROUTES,MAX_TOWNS,ROUTE_TIMBER_CAP,potentials} from './depth.mjs';

const WINTER = 3;
                                                                                            
export function settlementLink(state           ,tileId       ,expedition               ){
  if(expedition&&(expedition.tile!==tileId||!Number.isSafeInteger(expedition.cargo.timber)||expedition.cargo.timber<0||
    !state.towns.some(t=>t.id===expedition.sponsorId&&t.stocks.timber>=expedition.cargo.timber)))return null;
  const tile=depthGeography.tile(state.world,tileId);
  if(!tile||tile.terrain==='water'||!state.towns.length||
      state.towns.length>=MAX_TOWNS||state.routes.length>=MAX_ROUTES||
      state.towns.some(t=>{
        const source=depthGeography.tile(state.world,t.tile);
        return !source||Math.max(Math.abs(source.x-tile.x),Math.abs(source.y-tile.y))<FOUNDING_SPACING;
      }))return null;
  const candidates=state.towns.flatMap(t=>{
    const route=depthGeography.route(state.world,t.tile,tileId);
    if(!route||route.capacity<1||route.cost>ROUTE_TIMBER_CAP)return [];
    const contribution=Math.min(route.cost,t.stocks.timber-(t.id===expedition?.sponsorId?expedition.cargo.timber:0));
    const outpostPayment=Math.min(route.cost-contribution,expedition?.cargo.timber??0);
    return [{originId:t.id,origin:t.name,timber:route.cost,capacity:route.capacity,
      shortBy:route.cost-contribution-outpostPayment,
      ...(expedition?{originPayment:contribution,outpostPayment}:{})}];
  }).sort((a,b)=>a.shortBy-b.shortBy||a.timber-b.timber||b.capacity-a.capacity||a.originId-b.originId);
  // These are terrain ceilings, not forecasts of workforce, harvest or nutrition.
  const winterFood=potentials(state.world,depthGeography,tileId,WINTER).food;
  return candidates.length?Object.freeze({kind:'quote'         ,...candidates[0],winterFood}):Object.freeze({kind:'no-link'         ,winterFood});
}
