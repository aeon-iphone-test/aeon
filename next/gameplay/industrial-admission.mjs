import {provenIndustrialChain} from './industrial-chain-proof.mjs';
// Private profile. A synchronous permit binds verified replay facts to exactly one era command.
// The folded native snapshot is a bounded local-save trust anchor, not a cryptographic signature.
let permit;
export const industrialResearch=c=>c?.type==='research'&&c.tech==='industrial-logistics';
export function industrialProblem(era,rows){
 if(era.progress.technologies.includes('industrial-logistics'))return 'Industrial Logistics is already researched.';
 if(era.progress.objective!=='achieved'||!era.progress.technologies.includes('freight-scheduling'))return 'Complete Commonwealth and Freight Scheduling first.';
 const turn=era.world.turn,r=rows.slice(-4);
 if(r.length!==4||!r.every((x,i)=>x.turn===turn-3+i&&x.commonwealth&&x.needed>0&&x.actual===x.needed))
  return 'Close four fully fed Commonwealth seasons before Industrial Logistics.';
 if(r.reduce((n,x)=>n+x.toolTowns.length,0)<2&&!provenIndustrialChain(r))return 'Complete two paid tool-housing builds or prove a working ore-to-tools chain in the last four seasons.';
 if(r.filter(x=>x.roads&&(x.oreHaul>0||x.toolFreight.length||x.timberFreight.length)).length<2)
  return 'Fund Roads and deliver industry freight in two of those seasons.';
}
export function submitResearchWithEvidence(port,command,priorCloses){
 if(!industrialResearch(command))return port.submit(command);
 const era=port.snapshot().world.era,problem=industrialProblem(era,priorCloses);
 if(problem||permit)return Object.freeze({ok:false,reason:problem??'Industrial research already in progress.'});
 permit={seed:era.world.seed,turn:era.world.turn,knowledge:era.progress.knowledge};
 try{return port.submit(command);}finally{permit=undefined;}
}
export function consumeIndustrialPermit(era){
 if(!permit||permit.seed!==era.world.seed||permit.turn!==era.world.turn||permit.knowledge!==era.progress.knowledge)return false;
 // One lower research call per admission; observers cannot reuse it.
 permit={};
 return true;
}
