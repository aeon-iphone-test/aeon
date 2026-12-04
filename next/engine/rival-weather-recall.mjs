import {depthGeography as geo} from './depth-geography.mjs';
import {activeCropPotential,demandOf,FARM_PER_WORKER,potentials,workersOf} from '../gameplay/depth.mjs';
import {cropCap,drySpellForecast} from '../gameplay/regional-dry-spells.mjs';
import {legal} from '../gameplay/polity.mjs';

// This is a discretionary warning response, not a new emergency action or a food grant.
export function warningFarmRecall(world,realm,ordinary,limit,from){
  if(from===undefined||ordinary.length>=limit)return ordinary;
  const base=world.realms[realm-1]?.state.base;
  if(!base)return ordinary;
  const {seed,height}=base.world, turn=world.turn;
  const spell=drySpellForecast(seed,height,turn,from);
  if(!spell||spell.from!==turn+1)return ordinary;
  const now=geo.season(turn), next=geo.season(turn+1);
  let best, highest=0;
  for(const town of base.towns){
    if(town.focus!=='materials'||base.routes.some(r=>r.good==='food'&&r.to===town.id)||
      ordinary.some(({command:c})=>c.town===town.id||c.sponsor===town.id||
        (c.type==='open-route'&&c.good==='food'&&c.to===town.id)))continue;
    const row=geo.tile(base.world,town.tile)?.y;
    if(!Number.isInteger(row)||row<spell.firstRow||row>spell.lastRow)continue;
    const people=town.adults+town.youth+town.elders, work=FARM_PER_WORKER*workersOf(town);
    const present=Math.min(work,activeCropPotential(base,geo,town.tile,from).food);
    const clear=potentials(base.world,geo,town.tile,next).food;
    const capped=cropCap(clear,spell);
    if(!present||!capped||capped>=clear||!people)continue;
    const benefit=Math.min(present,demandOf(people,now)+demandOf(people,next)-town.stocks.food);
    if(benefit<=0||benefit<highest||(benefit===highest&&best&&best.command.town<town.id))continue;
    const command={type:'set-focus',town:town.id,focus:'food'};
    if(legal(world,realm,command)!==null)continue;
    best={command,motive:'food-reserve'};highest=benefit;
  }
  return best?[...ordinary,best]:ordinary;
}
