/** Bounded selection from already viable receivers; no changes to food, housing, health or adults. */
export function nearestViableDestination                       (candidates             ,cost                        ){
 let best            ,low=Infinity;
 for(const town of candidates){
  const distance=cost(town);
  if(distance===undefined||!Number.isSafeInteger(distance)||distance<1)continue;
  if(distance<low||(distance===low&&best!==undefined&&town.id<best.id)){
   best=town;low=distance;
  }
 }
 return best;
}
