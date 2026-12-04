// Stack-local labor commitment. No state, command surface, or reusable save token.
let active;
export function withSeasonalCraft(plan, execute) {
 const old=active;active=plan;
 try{return execute();}finally{active=old;}
}
export function doesSeasonalCraft(base,town) {
 return active?.seed===base.world.seed&&active.turn===base.turn&&active.town===town.id&&town.focus==='food';
}
