// Portable backups contain exact version-4 save bytes with an integrity checksum, not a signature.
export const MAX_BACKUP_BYTES=1024*1024;
const utf8=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const scenarios=new Set(['riverlands','uplands']);

export async function validateBackup(file,restore,scenario){
  if(!scenarios.has(scenario))throw new Error('Unknown campaign.');
  if(!file||typeof file.arrayBuffer!=='function'||!Number.isSafeInteger(file.size)||
     file.size<1||file.size>MAX_BACKUP_BYTES)throw new Error('Choose a non-empty AEON backup up to 1 MiB.');
  const bytes=await file.arrayBuffer();
  if(bytes.byteLength!==file.size||bytes.byteLength>MAX_BACKUP_BYTES)throw new Error('Backup length changed while reading.');
  let text;
  try{text=decoder.decode(bytes);}catch{throw new Error('The backup is not valid UTF-8.');}
  let port;
  try{port=await restore(text);}catch{throw new Error('The backup is damaged or uses an unsupported version.');}
  if(port.getState().campaign.scenario!==scenario)throw new Error('This backup belongs to the other starting world. Switch worlds first.');
  return Object.freeze({text,port});
}

export async function importBackup(file,{restore,scenario,store,expected,onConfirm}){
  const checked=await validateBackup(file,restore,scenario);
  if(!await onConfirm({tick:checked.port.getState().tick,scenario}))return null;
  const text=await store.save(expected,checked.text);
  return Object.freeze({text,port:checked.port});
}

export function downloadBackup(text,scenario,document=globalThis.document){
  if(!scenarios.has(scenario)||typeof text!=='string'||!text||utf8.encode(text).length>MAX_BACKUP_BYTES)
    throw new Error('Cannot export this backup.');
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download='aeon-'+scenario+'.json';
  document.body.append(link);
  try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
