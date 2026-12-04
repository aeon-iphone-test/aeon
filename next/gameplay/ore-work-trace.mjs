const rows=new WeakMap();
const empty=Object.freeze([]);
let active=false;
// Used only by the explicit, synchronous forecast worker. Not serialized.
export const tracingOre=()=>active;
export function withOreTrace(run){
 const nested=active;active=true;
 try{return run();}finally{active=nested;}
}
export function attachOreTrace(ledger,values){if(active)rows.set(ledger,Object.freeze(values.map(Object.freeze)));}
export function carryOreTrace(from,to){if(active&&rows.has(from))rows.set(to,rows.get(from));}
export function readOreTrace(ledger){return active?rows.get(ledger)??empty:empty;}
