// M3 v2 balance constants. Network capacity, distance and route limits come from
// m3-contracts.mts; everything here is additive to the v1 balance table, which is unchanged.
export const RULES_VERSION_V2 = 2         ;

// Receiver storage headroom per resource, in units. Shipments stop at this cap.
export const STORAGE_CAP = 40;

// Upkeep paid from the origin town each season a road is operated.
export const UPKEEP_WOOD = 3;
export const UPKEEP_TOOLS = 1;

// Food reserve kept at the origin: next season's demand for its current population.
// Migration moves this many people per season from a town short of food to a receiver.
export const MIGRATION_PEOPLE = 1;

// Network objective: total ore delivered to one receiver, and stock held at that receiver in the same season.
export const NETWORK_GOAL = Object.freeze({ore: 4, tools: 2, food: 6});

// Workshop target: the industry workshop stops converting ore and wood once tools reach this stock,
// so delivered ore is not silently consumed when it could still be exported.
export const TOOLS_TARGET = 4;
