import {demandOf,workersOf} from '../gameplay/depth.mjs';
const people=t=>t.adults+t.youth+t.elders;
export function singleOreOrder(realm,season,committedTools){
 const {base}=realm.state;
 if(realm.id===1)return null;
 for(const road of base.routes){
  if(road.load!=='tools-order'||road.good!=='tools'||road.capacity<1)continue;
  const origin=base.towns.find(t=>t.id===road.from),buyer=base.towns.find(t=>t.id===road.to);
  if(!origin||!buyer||origin.focus!=='materials'||origin.stocks.ore!==0||origin.stocks.timber<3||
   origin.stocks.tools!==0||workersOf(origin)<2||people(origin)<1||origin.housing-people(origin)<2||
   origin.warnings.includes('hunger')||buyer.warnings.includes('hunger')||buyer.focus!=='food'||buyer.stocks.tools!==1||
   buyer.stocks.timber<2||committedTools(realm.id,buyer.id)!==2||
   origin.stocks.food<demandOf(people(origin),season)+demandOf(people(origin),(season+1)%4)||
   !base.routes.some(q=>q.good==='food'&&q.from===buyer.id&&q.to===origin.id&&q.lastShipped>0))continue;
  return origin.id;
 }
 return null;
}
