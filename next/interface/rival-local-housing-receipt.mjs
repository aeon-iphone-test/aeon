import {PROJECT_TIMBER_RESERVE} from '../gameplay/rival-workshop-transient.mjs';

// Conservative presentation only: the Chronicle already proved and replayed these states.
// Do not attribute stock to a town if either trade or a domestic road could have supplied it.
const relevant=new Set(['ore','tools','wood','timber']);
const townIn=(frame,realm,town)=>frame.actors.find(a=>a.id===realm)?.towns.find(t=>t.id===town);
const actorIn=(frame,realm)=>frame.actors.find(a=>a.id===realm);
export function linkedRivalLocalHousing(before,work,build,realm,town){
 if(realm!==2&&realm!==3)return null;
 if(!before||!work||!build||before.season+1!==work.season||work.season+1!==build.season)return null;
 const opening=townIn(before,realm,town),paid=townIn(work,realm,town),finished=townIn(build,realm,town);
 if(!opening||!paid||!finished||![opening,paid,finished].every(x=>Number.isInteger(x.ore)))return null;
 if(opening.tools!==0||paid.tools!==2||finished.tools!==0||opening.ore-paid.ore!==2||
    opening.timber-paid.timber!==2||paid.timber-finished.timber!==2||
    opening.housing!==paid.housing||finished.housing-paid.housing!==4)return null;
 const actor=actorIn(work,realm);
 if(actor?.workshopBalance?.tools!==2||actor.workshopBalance.ore!==2||actor.workshopBalance.timber!==2)return null;
 if(!work.projects?.some(p=>p.realm===realm&&p.town===town)||
     !Array.isArray(build.projects)||build.projects.some(p=>p.realm===realm&&p.town===town))return null;
 for(const frame of [work,build]){
  const roads=actorIn(frame,realm)?.domestic;
  if(!Array.isArray(roads)||roads.some(r=>relevant.has(r.good)&&(r.from===town||r.to===town)))return null;
  if(frame.market?.turn!==frame.season||frame.market.lots.some(l=>relevant.has(l.offer.good)&&
      [l.offer.from,l.offer.to].some(x=>x.realm===realm&&x.town===town)))return null;
 }
 return Object.freeze({worked:work.season,built:build.season,town,beds:4,tools:2});
}
export function renderRivalLocalHousing(section,document,previous,work,build,realm,town){
 const proof=linkedRivalLocalHousing(previous,work,build,realm,town.id);
 if(!proof)return null;
 const line=document.createElement('p');line.dataset.testid='rival-local-housing';
 line.textContent=town.name+' made '+proof.tools+' tools in Season '+proof.worked+' and used them to add '+proof.beds+' beds the next season.';
 section.appendChild(line);return line;
}

// Consume committed evidence once per snapshot, not once per settlement or pan frame.
export function createRivalLocalBuildMarkers(game){
 let seen, eligible;
 return (realm,town,turn)=>{
  const snapshot=game.snapshot();
  if(snapshot.world.era.world.turn!==turn)return false;
  if(snapshot!==seen){
   const frames=game.settledRivalFrames(),current=frames.at(-1);
   eligible=new Set();
   if(current?.season===turn){
    for(const actor of current.actors){
     if(actor.id!==2&&actor.id!==3)continue;
     for(const t of actor.towns){
      if(linkedRivalLocalHousing(frames.at(-3),frames.at(-2),current,actor.id,t.id)){
       eligible.add(actor.id+':'+t.id);
      }
     }
    }
   }
   seen=snapshot;
  }
  return eligible.has(realm+':'+town);
 };
}

// Separate international timber receipt from domestic housing and other tool transfers.
export function linkedRivalTimberCraft(prev,trade,craft,realm,id){
 if(!prev||!trade||!craft||(realm!==2&&realm!==3))return null;
 if(trade.season!==prev.season+1||craft.season!==trade.season+1)return null;
 if(trade.market?.turn!==trade.season||craft.market?.turn!==craft.season)return null;
 const touches=side=>side.realm===realm&&side.town===id;
 const lots=frame=>frame.market.lots.filter(x=>relevant.has(x.offer.good)&&[x.offer.from,x.offer.to].some(touches));
 const bought=lots(trade), follow=lots(craft);
 if(bought.length!==1||follow.length)return null;
 const lot=bought[0];
 if(!['wood','timber'].includes(lot.offer.good)||lot.offer.from.realm!==(realm===2?3:2)||!touches(lot.offer.to)||
    !Number.isSafeInteger(lot.units)||!Number.isSafeInteger(lot.cost)||lot.units<=0||lot.cost<=0)return null;
 for(const frame of [trade,craft]){
  const road=actorIn(frame,realm)?.domestic;
  if(!Array.isArray(road)||road.some(x=>relevant.has(x.good)&&(x.from===id||x.to===id)))return null;
 }
 const [a,b,c]=[prev,trade,craft].map(z=>actorIn(z,realm)?.towns.find(x=>x.id===id));
 if(!a||!b||!c||a.tools!==0||b.tools!==0||b.timber-a.timber!==lot.units||b.ore!==a.ore)return null;
 const balance=actorIn(craft,realm)?.workshopBalance;
 if(!balance||balance.tools<=0||c.tools!==balance.tools||b.ore-c.ore!==balance.ore||
    b.timber-c.timber!==balance.timber||balance.tools!==balance.ore||balance.tools!==balance.timber)return null;
 if(c.timber<PROJECT_TIMBER_RESERVE||c.timber-lot.units>=PROJECT_TIMBER_RESERVE)return null;
 return {unit:lot.units,cost:lot.cost,tools:balance.tools,seller:lot.offer.from.realm};
}

export function renderRivalTimberCraft(section,document,previous,trade,craft,realm,town,sellerName){
 const proof=linkedRivalTimberCraft(previous,trade,craft,realm,town.id);
 if(!proof)return null;
 const seller=sellerName(proof.seller);
 if(!seller)return null;
 const line=document.createElement('p');
 line.dataset.testid='rival-paid-timber-crafted';
 line.textContent=town.name+' bought '+proof.unit+' timber from '+seller+' for '+proof.cost+
  (proof.cost===1?' credit':' credits')+' in Season '+trade.season+
  ' and made '+proof.tools+(proof.tools===1?' tool':' tools')+' the next season.';
 section.appendChild(line);
 return line;
}
