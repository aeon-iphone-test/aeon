// M4 Border Accord constants (RulesV3). These are additive to V2; V2 balance is unchanged.
                                                    

export const RULES_VERSION_V3 = 3         ;

export const TRUST_MIN = 0;
export const TRUST_MAX = 6;
export const INITIAL_TRUST = 1;
export const COMPACT_TRUST = 3;
export const NEIGHBOR_NAME = 'Bracken League';
export const NEIGHBOR_NAME_MAX = 32;

// Aid (food, per charter). Council is cheaper per aid; Stewards pay more food for each aid.
export const AID_FOOD                                    = Object.freeze({council: 2, stewards: 3});
// Outpost claim (wood, per charter). Stewards make outposts cheaper.
export const CLAIM_WOOD                                    = Object.freeze({council: 3, stewards: 2});

export const COMPACT_RANGE = 8;     // Manhattan distance from the neighbour for towns that can deal with it.
export const COMPACT_KNOWLEDGE = 1;
export const TRADE_FOOD = 2;
export const TRADE_ORE = 1;
export const ACCORD_FOOD = 4;       // total food exported to complete the accord.
export const ACCORD_TRUST = 3;
export const OUTPOST_MIN_RANGE = 2; // Manhattan distance from the selected town.
export const OUTPOST_MAX_RANGE = 3;
