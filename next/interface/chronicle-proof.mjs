// Portable historical result only. No IndexedDB access or change to a game backup.
export const PROOF_MAGIC='AEON-CIVIC-CHRONICLE-PROOF-1\n';
export const PROOF_MAX_BYTES=4*1024*1024;
const enc=new TextEncoder();
const size=s=>enc.encode(s).byteLength;
const check=(yes,message)=>{if(!yes)throw Error(message);};
const choices=Object.freeze(['domestic-investment','diversified-supply']);
export function createChronicleProofs(resume){
  const checked=raw=>{
    check(typeof raw==='string'&&raw.length>0&&raw.length<=16*1024*1024,'Invalid campaign checkpoint size.');
    const port=resume(raw);
    check(port.checkpoint()===raw,'Campaign checkpoint is not canonical.');
    return port;
  };
  const id=port=>{
    const w=port.snapshot().world.era.world;
    return {seed:w.seed,turn:w.turn};
  };
  const derive=(port,path)=>{
    check(choices.includes(path),'Choose a supported Chronicle path.');
    const s=port.snapshot(),t=id(port).turn,j=s.chronicle;
    const witness=path==='domestic-investment'?j.domesticInvestment:j.diversifiedSupply;
    check(witness&&s.world.era.progress.objective==='achieved'&&j.rows.length===4&&j.rows.at(-1).turn===t,
      'There is no completed Chronicle result in the current window.');
    return Object.freeze({path,seed:id(port).seed,at:t,first:j.rows[0].turn,witness});
  };
  function proofPacket(path,raw){
    check(choices.includes(path),'Choose a supported Chronicle path.');
    const prefix=PROOF_MAGIC+path+'\n';
    check(typeof raw==='string'&&prefix.length+raw.length<=PROOF_MAX_BYTES
       &&prefix.length+size(raw)<=PROOF_MAX_BYTES,'This Chronicle proof exceeds the archive limit.');
    return prefix+raw;
  }
  function inspectProof(packet){
    check(typeof packet==='string'&&packet.startsWith(PROOF_MAGIC)&&packet.length<=PROOF_MAX_BYTES,
      'Not a supported Chronicle proof.');
    const end=packet.indexOf('\n',PROOF_MAGIC.length);
    check(end>0&&end-PROOF_MAGIC.length<32,'Invalid Chronicle proof header.');
    const path=packet.slice(PROOF_MAGIC.length,end),raw=packet.slice(end+1);
    check(proofPacket(path,raw)===packet,'Noncanonical Chronicle proof.');
    return derive(checked(raw),path);
  }
  function makeProof(raw,path){
    const packet=proofPacket(path,raw);
    return Object.freeze({packet,archive:inspectProof(packet)});
  }
  return Object.freeze({makeProof,inspectProof});
}

// Render only for a real currently eligible result; stale DOM never exports a new campaign.
export function mountProofExport({document,card,snapshot,isCurrent,path,exportProof}){
  const button=document.createElement('button');
  button.type='button';button.className='aeon-d-btn';
  button.dataset.testid='chronicle-proof-'+path;
  const label=path==='domestic-investment'?'Domestic Investment':'Diversified Supply';
  button.textContent='Export '+label+' proof';
  button.addEventListener('click',()=>{
    if(isCurrent(snapshot))return exportProof(path);
  });
  card.appendChild(button);
}
