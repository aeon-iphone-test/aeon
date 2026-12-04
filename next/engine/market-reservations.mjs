/** Version-neutral batch arithmetic for a disposable market experiment, not a settlement authority. */
                                                     
import {affordableUnits,executableCost,MAX_MARKET_INPUT} from './market-ranking.mjs';
import {integer,requireValid} from './validation.mjs';

                                                    
                                                                                                         
                                              
                                                                                    
const key=(e         )=>e.realm+':'+e.town;
export function previewProtectedMarketBatch(primary              ,candidates                         ,
    opening                           ,buyer        =1) {
  requireValid(opening.length===3&&candidates.length<=256,'Unexpected market envelope.');
  for(const a of opening)requireValid(integer(a.realm,1,3)&&integer(a.credits,0,MAX_MARKET_INPUT)&&
    integer(a.reserve,0,MAX_MARKET_INPUT),'Invalid market account.');
  const accounts=new Map(opening.map(a=>[a.realm,{...a,spent:0,received:0}]));
  requireValid(accounts.size===opening.length,'Duplicate market account.');
  const lots                                                 =[];
  function evaluate(offer              ){
    const source=accounts.get(offer.from.realm),target=accounts.get(offer.to.realm);
    requireValid(source&&target&&source!==target&&integer(offer.from.town,1,MAX_MARKET_INPUT)&&
      integer(offer.to.town,1,MAX_MARKET_INPUT)&&integer(offer.executable,1,MAX_MARKET_INPUT)&&
      integer(offer.quote,25,400)&&integer(offer.net,1,375),'Invalid physical market offer.');
    // Same-close outgoing payments can spend the opening balance only, never money earned just now.
    const headroom=MAX_MARKET_INPUT-(source.credits+source.received-source.spent);
    const budget=Math.max(0,Math.min(target.credits-target.spent-target.reserve,headroom,1_000));
    const units=affordableUnits(offer.executable,offer.quote,budget);
    const cost=executableCost(units,offer.quote);
    return {offer,units,cost};
  }
  function post(lot                            ){
    if(lot.units===0)return;
    accounts.get(lot.offer.from.realm) .received+=lot.cost;
    accounts.get(lot.offer.to.realm) .spent+=lot.cost;
    lots.push(lot);
  }
  const original=evaluate(primary);
  requireValid(original.units===primary.executable,'Primary quote not executable as selected.');
  post(original);
  const used=new Set([key(primary.from),key(primary.to)]);
  // Conservative prototype: no route touches either primary endpoint, so no goods or capacity are counted twice.
  const eligible=candidates
    .filter(x=>x.id!==primary.id&&x.good==='food'&&x.to.realm===buyer&&!used.has(key(x.from))&&!used.has(key(x.to)))
    .map(evaluate).filter(x=>x.units>0)
    .sort((a,b)=>b.units*b.offer.net-a.units*a.offer.net||(a.offer.id<b.offer.id?-1:a.offer.id>b.offer.id?1:0));
  if(eligible[0])post(eligible[0]);
  const close=[...accounts.values()].map(a=>({realm:a.realm,opening:a.credits,spent:a.spent,received:a.received,
    closing:a.credits-a.spent+a.received})).sort((a,b)=>a.realm-b.realm);
  requireValid(close.every(a=>integer(a.closing,0,MAX_MARKET_INPUT))&&
    close.reduce((n,a)=>n+a.closing-a.opening,0)===0,'Market batch is not conserved.');
  return {lots,close};
}
