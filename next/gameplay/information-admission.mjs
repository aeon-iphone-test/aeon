// Applied to an authoritative Chronicle projection, never imported client data.
// This admission quote does not change the campaign or advance a season.
export const INFORMATION_NETWORKS='information-networks';
export const INFORMATION_COST=12;
export function informationProblem(era,history,{unclosed=false,chapterFinished=false}={}){
 const p=era?.progress;
 if(p?.era==='information'||p?.technologies.includes(INFORMATION_NETWORKS))return 'Information Networks is already researched.';
 if(p?.era!=='industrial'||!p?.technologies.includes('industrial-logistics'))return 'Reach the Industrial era and research Industrial Logistics first.';
 if(chapterFinished)return 'Keep the finished Industrial archive and continue a separate campaign copy.';
 if(unclosed)return 'Close or cancel pending orders before choosing a new era.';
 const turn=era.world.turn, rows=history?.rows;
 if(!history?.industrialOperation?.complete||!Array.isArray(rows)||rows.length<4)
  return 'Complete two fully provisioned Industrial production cycles first.';
 const recent=rows.slice(-4);
 if(!recent.every((r,i)=>r.turn===turn-3+i&&r.industrialActive&&r.needed>0&&r.actual===r.needed&&r.roads&&r.granary)
    ||!recent.some(r=>Number.isSafeInteger(r.foodHaul)&&r.foodHaul>0))
  return 'Fund Roads and Granary for four fully fed seasons with an actual food shipment.';
 if(!Number.isSafeInteger(p.knowledge)||p.knowledge<INFORMATION_COST)return 'Information Networks costs 12 Knowledge.';
}

let active;
export const informationResearch=c=>c?.type==='research'&&c.tech===INFORMATION_NETWORKS;
export function researchInformation(port,command,rows,industrialOperation){
 const era=port.snapshot().world.era;
 const issue=informationProblem(era,{rows,industrialOperation:industrialOperation(rows,era.world.turn)});
 if(issue||active)return Object.freeze({ok:false,reason:issue??'An Information order is already running.'});
 if(Object.keys(command).sort().join(',')!=='tech,turn,type'||command.turn!==era.world.turn)
  return Object.freeze({ok:false,reason:'Research in the current season.'});
 active={seed:era.world.seed,turn:era.world.turn,knowledge:era.progress.knowledge};
 try{return port.submit({type:'research',tech:INFORMATION_NETWORKS});}
 finally{active=undefined;}
}
export function consumeInformationPermit(era){
 if(!active||active.seed!==era.world.seed||active.turn!==era.world.turn||active.knowledge!==era.progress.knowledge)return false;
 active=Object.freeze({});
 return true;
}
