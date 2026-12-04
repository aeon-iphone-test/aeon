import {suggestJointExpedition} from '../gameplay/joint-frontier.mjs';
import {demandOf,potentials,depthRules,singleTickSupplyRules} from '../gameplay/depth.mjs';
import {depthGeography as geo} from './depth-geography.mjs';
import {legal,CLAIM_RANGE} from '../gameplay/polity.mjs';

const pop=t=>t.adults+t.youth+t.elders;
const issue=(q,c,limit,motive)=>{
 const chosen=q.findIndex(x=>x.command.type==='mark-claim');
 if(chosen>=0)return q.map((x,i)=>i===chosen?{command:c,motive}:x);
 if(q.length<limit)return [...q,{command:c,motive}];
 return q;
};
const foodRoad=(from,to)=>({type:'open-route',from,to,good:'food',load:'food-buffer',funding:'joint'});

export function joinFarmExpedition(world,rival,q,limit,options){
 if(rival.progress.objective!=='achieved'||!rival.progress.technologies.includes('freight-scheduling'))return q;
 const r=world.realms.find(x=>x.id===rival.id),{base}=r.state;
 if(base.towns.some(t=>t.health<65||t.warnings.includes('hunger')))return q;
 const equipment=base.routes.find(x=>x.good==='tools'&&x.load==='tools-order');
 if(!equipment||!base.routes.some(x=>x.good==='food'&&x.from===equipment.to&&x.to===equipment.from))return q;
 if(q.some(x=>x.command.type==='found-expedition'))return q;
 if(base.towns.length===3){
  const outpost=base.towns.find(t=>t.id!==equipment.from&&t.id!==equipment.to);
  if(!outpost||outpost.focus!=='food'||!pop(outpost)||base.routes.some(x=>x.from===outpost.id))return q;
  const command=foodRoad(outpost.id,equipment.to);
  if(legal(world,rival.id,command)!==null||!depthRules.step(base,command,geo).ok)return q;
  return issue(q,command,limit,'haul-access');
 }
 if(base.towns.length!==2)return q;
 const taken=new Set(world.claims.filter(c=>c.realm===rival.id).map(c=>c.tile));
 const sites=new Set(taken);
 for(const town of base.towns){
  const a=base.world.tiles[town.tile];
  for(let dy=-CLAIM_RANGE;dy<=CLAIM_RANGE;dy++)for(let dx=-CLAIM_RANGE;dx<=CLAIM_RANGE;dx++){
   const x=a.x+dx,y=a.y+dy;
   if(x>=0&&x<base.world.width&&y>=0&&y<base.world.height)sites.add(y*base.world.width+x);
  }
 }
 // Limit exact joint quotes after comparing local winter food, then stable ID.
 const ranked=[...sites].flatMap(tile=>{
  const mark={type:'mark-claim',tile},name='Farm '+tile;
  if(!taken.has(tile)&&legal(world,rival.id,mark)!==null||
     legal(world,rival.id,{type:'found',tile,name})!==null)return [];
  const winter=potentials(base.world,geo,tile,3).food;
  return winter>=6?[{tile,mark,name,winter,held:taken.has(tile)}]:[];
 }).sort((a,b)=>Number(b.held)-Number(a.held)||b.winter-a.winter||a.tile-b.tile).slice(0,15);
 for(const {tile,mark,name,held} of ranked){
  const p=suggestJointExpedition(base,geo,tile);
  if(!p||p.sponsorId!==equipment.to||p.backerId!==equipment.from)continue;
  const venture={type:'found-expedition',tile,sponsor:p.sponsorId,backer:p.backerId,name};
  if(held&&legal(world,rival.id,venture)!==null)continue;
  const after=depthRules.step(base,venture,geo);
  if(!after.ok)continue;
  // Preserve the existing farm and protect the new outpost even if the normal
  // queue cannot add its food road until next close.
  const road=foodRoad(base.nextTownId,equipment.to);
  const projected=singleTickSupplyRules(undefined,options.meals,options.shifts,options.geographic,options.care,
   undefined,options.weatherFrom,options.headroom);
  let x=after.state,ok=true;
  for(let i=0;i<4;i++){
   if(i===1){const newRoad=depthRules.step(x,road,geo);if(!newRoad.ok){ok=false;break;}x=newRoad.state;}
   const needed=x.towns.reduce((n,t)=>n+demandOf(pop(t),geo.season(x.turn)),0);
   const step=projected.step(x,{type:'advance'},geo);
   if(!step.ok||step.state.ledger.consumed.food!==needed||step.state.ledger.deaths>0){ok=false;break;}
   x=step.state;
  }
  if(ok)return issue(q,held?venture:mark,limit,'productive-land');
 }
 return q;
}
