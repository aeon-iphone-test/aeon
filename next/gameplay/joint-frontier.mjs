import {demandOf,potentials} from './depth.mjs';
import {EXPEDITION_COHORT,EXPEDITION_CARGO,MAX_EXPEDITION_COST,planFrontierExpedition} from './polity-frontier-expedition.mjs';

const people=t=>t.youth+t.adults+t.elders;
const validRoute=r=>r&&r.cost>=1&&r.cost<=MAX_EXPEDITION_COST&&r.capacity>=1;

/** Existing expedition law, with one nearby donor paying actual cargo and both travel legs. */
export function jointExpedition(base,geo,crewId,backerId,tile){
 if(crewId===backerId||planFrontierExpedition(base,geo,crewId,tile))return null;
 const crew=base.towns.find(t=>t.id===crewId),backer=base.towns.find(t=>t.id===backerId),site=geo.tile(base.world,tile);
 if(!crew||!backer||!site||site.terrain==='water'||crew.tile===tile||backer.tile===tile||
  crew.focus!=='food'||crew.health<75||backer.health<75||!people(backer)||
  crew.warnings.includes('hunger')||backer.warnings.includes('hunger')||
  crew.youth<EXPEDITION_COHORT.youth||crew.adults-EXPEDITION_COHORT.adults<2||
  !base.routes.some(r=>r.good==='food'&&r.from===crewId&&r.to===backerId&&r.lastShipped>0))return null;
 const route=geo.route(base.world,crew.tile,tile),pack=geo.route(base.world,backer.tile,crew.tile);
 if(!validRoute(route)||!validRoute(pack)||Math.min(...[0,1,2,3].map(season=>potentials(base.world,geo,tile,season).food))<6)return null;
 // One separately paid provision trip, then party and cargo use the original travel ration.
 const travelFood=Math.ceil(route.cost/4)+Math.ceil(pack.cost/4),next=geo.season(base.turn+1),season=geo.season(base.turn);
 const retained=people(crew)-EXPEDITION_COHORT.adults-EXPEDITION_COHORT.youth, cargo=EXPEDITION_CARGO;
 const obligated=base.routes.filter(r=>r.good==='food'&&r.from===backerId).reduce((n,r)=>n+r.lastShipped,0);
 if(crew.stocks.food<demandOf(retained,season)||backer.stocks.food-cargo.food-travelFood<
    demandOf(people(backer),season)+demandOf(people(backer),next)+obligated||
    backer.stocks.timber<cargo.timber)return null;
 return Object.freeze({sponsorId:crewId,backerId,tile,travelFood,cargo,crew:EXPEDITION_COHORT,
  routeCost:route.cost,packingCost:pack.cost});
}

export function suggestJointExpedition(base,geo,tile){
 const plans=[];
 for(const crew of base.towns)for(const backer of base.towns){
  const p=jointExpedition(base,geo,crew.id,backer.id,tile);
  if(p)plans.push(p);
 }
 plans.sort((a,b)=>a.routeCost+a.packingCost-b.routeCost-b.packingCost||a.sponsorId-b.sponsorId||a.backerId-b.backerId);
 return plans[0]??null;
}
