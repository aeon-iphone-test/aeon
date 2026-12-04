                                                       
                                                                                             
// Derived ephemeral evidence: copied alongside a just-committed ledger, never serialized or trusted on load.
const evidence=new WeakMap                                     ();
const empty                         =Object.freeze([]);
export function attachMigrationMoves(ledger           ,moves                         ){
 if(moves.length!==ledger.migrated)throw Error('Migration trace does not match the ledger.');
 if(moves.length)evidence.set(ledger,Object.freeze(moves.map(m=>Object.freeze({...m}))));
}
export function carryMigrationMoves(before           ,after           ){
 const moves=evidence.get(before);
 if(moves)evidence.set(after,moves);
}
export function migrationMoves(ledger           ){return evidence.get(ledger)??empty;}
