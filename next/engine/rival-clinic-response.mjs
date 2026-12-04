import {settleRivalSeason} from '../gameplay/rival-era.mjs';
import {PROGRAM_COST} from '../gameplay/region.mjs';

const eligibleTown=t=>{
  const residents=t.adults+t.youth+t.elders;
  return residents>0&&residents<=t.housing&&t.health<60&&!t.warnings.includes('hunger');
};
// Fund both in the real program order, never at the expense of the ordinary Granary priority.
export function keepFundedClinic(world,id,progress,chosen){
  const r=world.realms[id-1].state;
  if(!progress.technologies.includes('public-health')||!r.civic.report.funded.includes('clinic')||
     r.civic.treasury<PROGRAM_COST.granary+PROGRAM_COST.clinic||!r.base.towns.some(eligibleTown))return chosen;
  // Do not interfere with a multi-proposal program plan.
  const programs=chosen.filter(p=>p.command.type==='set-programs');
  const item=programs[0];
  if(programs.length!==1||item.command.priorities.length!==1||item.command.priorities[0]!=='granary')return chosen;
  return chosen.map(p=>p===item?{...p,command:{...p.command,priorities:['granary','clinic']}}:p);
}
export function researchFundedRecovery(ordinary,before,after,id,progress){
  if(ordinary.learned||progress.technologies.includes('public-health'))return ordinary;
  const prior=before.realms[id-1].state, now=after.realms[id-1].state;
  if(!now.civic.priorities.includes('clinic')||!now.civic.report.funded.includes('clinic')||
    now.civic.treasury<PROGRAM_COST.granary+PROGRAM_COST.clinic)return ordinary;
  if(!now.base.towns.some(t=>{
    const p=prior.base.towns.find(old=>old.id===t.id);
    return p&&eligibleTown(t)&&t.health>p.health;
  }))return ordinary;
  const result=settleRivalSeason(before,after,id,progress,'public-health');
  return result.learned?result:ordinary;
}
