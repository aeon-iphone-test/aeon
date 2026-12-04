import {eraRules,TECH_DATA} from '../gameplay/era.mjs';
import {submitResearchWithEvidence} from '../gameplay/industrial-admission.mjs';
import {validateIndustryCloses} from './rival-industry-ledger.mjs';

export const INDUSTRIAL_TECH='industrial-logistics';

/** Called only on the engine's committed close; does not accept a player command. */
export function payIndustrialResearch(world,actor,era,rows){
 const failed=reason=>({ok:false,reason});
 const current=world.realms.find(r=>r.id===actor);
 if(!current||era.world.seed!==world.seed||era.world.turn!==world.turn||
   era.world.realms.find(r=>r.id===1)?.state!==current.state)
  return failed('Industrial evidence does not match the research actor.');
 // A current close cannot use another realm's receipts or incomplete evidence.
 if(rows.length!==4)return failed('Industrial Logistics needs four proved seasons.');
 try{validateIndustryCloses(rows,world.turn-4,world.turn,actor,world.seed);}
 catch{return failed('Industrial evidence is invalid for this actor and close.');}
 const command=Object.freeze({type:'research',tech:INDUSTRIAL_TECH});
 const result=submitResearchWithEvidence({
  snapshot:()=>({world:{era}}),
  submit:received=>received===command?eraRules.research(era,INDUSTRIAL_TECH):failed('Unexpected research command.')
 },command,rows);
 if(result.ok&&(TECH_DATA[INDUSTRIAL_TECH].cost!==10||
   result.progress.knowledge!==era.progress.knowledge-10||
   result.progress.era!=='industrial'||!result.progress.technologies.includes(INDUSTRIAL_TECH)))
  throw new Error('Industrial purchase did not settle at the exact common price.');
 return result;
}
