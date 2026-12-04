// Pure campaign guidance for the D5 player. Data in, advice out: no engine import, no randomness, no I/O. The advice names
// the first constraint that stops the objective and the next action a player can take. It never forecasts an outcome.

// Site worth for a settlement, compared lexicographically: food first (a town that cannot feed itself collapses), then
// timber (routes cost timber), then ore. Scales keep each field from overflowing into the next. A documented helper
// choice, not an engine rule.
const TIMBER_SCALE = 100_000;
const FOOD_SCALE = 10_000_000;
export function siteScore(p                                                                        )         {
  return p.food * FOOD_SCALE + p.timber * TIMBER_SCALE + Math.min(p.ore, TIMBER_SCALE - 1);
}

// What the player can see, as plain data. The engine state is summarised by the caller; this module never reads it.
                              
                                                         
                                                                          
                                                                                    
                                                                            
                             
                       
                             
                                                                                   
                                                                    
                                   
 

                         
                                                                  
                                       
 

export const ROUTE_TIMBER = 20;      // a route's opening cost is paid from the source town's timber

// The single next action, and everything still blocking the objective. The order is the player's order of need: people
// first, then food, then the route, then the institutions. A won campaign says so and offers nothing to fix.
export function advise(i             )         {
  const blockers           = [];
  if (i.era !== 'commonwealth') blockers.push('Research toward the commonwealth era');
  if (i.routesShipping === 0) blockers.push('Open a route that delivers goods');
  if (i.livingTowns < 2) blockers.push(`Found a second town (have ${i.livingTowns} living)`);
  if (i.rivalry && !i.truce) blockers.push('End the rivalry with a neighbouring realm (offer a truce)');
  if (i.objective === 'achieved') return {next: 'The campaign is won. Keep the towns fed and the route open.', blockers: []};
  if (i.livingTowns === 0) return {next: 'Found your first settlement on a site with food.', blockers};
  if (i.livingTowns === 1) return {next: 'Found a second town within five tiles of the first.', blockers};
  if (i.hungryTowns > 0) {
    const granary = i.granariesKnown ? ' Then adopt the granary program.' : ' Research Granaries to unlock the granary program.';
    return {next: 'Feed the hungry towns: set them to food focus.' + granary, blockers};
  }
  if (i.routesShipping === 0) {
    const short = Math.max(0, ROUTE_TIMBER - i.maxTimber);
    const timber = short > 0 ? ` It needs ${ROUTE_TIMBER} timber at its source; you have ${i.maxTimber}.` : '';
    return {next: 'Open a route between your towns.' + timber, blockers};
  }
  if (i.rivalry && !i.truce) return {next: 'Offer a truce to the rival you trust.', blockers};
  return {next: 'Research the next technology when your knowledge allows (' + i.knowledge + ' now).', blockers};
}
