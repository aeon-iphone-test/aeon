// M5 campaign constants (RulesV4). Research costs and effect text come from m5-contracts.mts (RESEARCH).
// V1–V3 balance is unchanged.
                                                        

export const ERAS                         = Object.freeze(['foundation', 'agrarian', 'industrial']);

// Foundation -> Agrarian: at least one foundation-era technology, two towns whose populations total this,
// and this much knowledge from the acting town (the civilization aggregate is reduced by the same amount).
export const FOUNDING_POPULATION = 8;
export const FOUNDATION_KNOWLEDGE = 1;

// Agrarian -> Industrial: an agrarian-era technology, a completed Border Accord, domestic delivered ore,
// and tools spent from the acting town.
export const AGRARIAN_ORE = 4;
export const AGRARIAN_TOOLS = 2;

// Granaries: a food-priority town with positive food below this stock gains one food after each season.
export const GRANARY_FOOD = 1;
export const GRANARY_CAP = 40;

// Surveying: an uncontested outpost (more than this many steps from the neighbour) refunds wood.
export const SURVEY_REFUND_WOOD = 1;
export const UNCONTESTED_RANGE = 3;

// Toolmaking: an industry town with fewer than this many tools, ore and wood >= 1, gains one tool each season.
export const TOOLMAKING_TOOL_CAP = 4;
export const TOOLMAKING_ORE = 1;
export const TOOLMAKING_WOOD = 1;

// Civic Records: a compact opened after at least one outpost refunds its knowledge fee.
export const CIVIC_REFUND_KNOWLEDGE = 1;

// Logistics: after a season, an origin with a positive shipment refunds one wood, capped at storage.
export const LOGISTICS_REFUND_WOOD = 1;
export const LOGISTICS_WOOD_CAP = 40;

// Campaign goal.
export const GOAL = Object.freeze({ore: 4, food: 6, tools: 2});
