import {TOOL_HOUSING} from '../depth-contracts.mjs';
                                                   
                                                            
                                                                          
     
                                                                          
                                                                                                 
                                                                            
                                                                   
                              
const same=(a         ,realm       ,town       )=>a.realm===realm&&a.town===town;

export function linkedRivalHousingReceipt(prior                ,current                ,realm       ,town       ){
 if(!prior||!current||current.season!==prior.season+1||prior.market?.turn!==prior.season||
  current.market?.turn!==current.season||realm===1)return null;
 const before=prior.actors.find(a=>a.id===realm)?.towns.find(t=>t.id===town);
 const after=current.actors.find(a=>a.id===realm)?.towns.find(t=>t.id===town);
 if(!before||!after||after.housing-before.housing!==TOOL_HOUSING.beds||
  before.tools!==TOOL_HOUSING.tools||after.tools!==0||before.timber-after.timber!==TOOL_HOUSING.timber)return null;
 if(current.market.lots.some(l=>l.offer.good==='tools'&&(same(l.offer.to,realm,town)||same(l.offer.from,realm,town))))return null;
 const lots=prior.market.lots.filter(({offer,units,cost})=>offer.good==='tools'&&offer.from.realm===1&&
  same(offer.to,realm,town)&&offer.destinationBefore===0&&units===TOOL_HOUSING.tools&&cost>0);
 if(lots.length!==1)return null;
 const {offer,units,cost}=lots[0] ;
 const receiptId=prior.season+':'+offer.id;
 const matches=(id       ,amount       )=>prior.market .accounts.find(a=>a.realm===id)?.settlements.filter(r=>r.receiptId===receiptId&&r.delta===amount).length===1;
 if(!matches(1,cost)||!matches(realm,-cost))return null;
 return Object.freeze({season:prior.season,builtSeason:current.season,sellerTown:offer.from.town,
  units,credits:cost,beds:TOOL_HOUSING.beds,receiptId});
}
