// Gameplay balance constants for GameplayRules (rulesVersion 1).
// All values are integers. Percentages are out of 100. Changing any value
// is a rules-version change and must be coordinated with DOT.
                                                                        

export const RULES_VERSION = 1         ;

// Season cycle. Tick t is season SEASONS[t % 4]; the season used by an
// advance is the season of the tick being advanced from.
export const SEASONS = ['spring','summer','autumn','winter']         ;
                                            

export const MIN_NAME_LENGTH = 1;
export const MAX_NAME_LENGTH = 32;
export const MIN_FOUNDING_SPACING = 3; // Chebyshev distance between settlement centres.
export const TERRITORY_RADIUS = 1;     // Settlement works tiles within this Chebyshev radius.
export const MAX_HOUSING = 24;
export const START_POPULATION = 4;
export const START_HOUSING = 6;
export const START_STOCK                                     = Object.freeze({
  food: 8, wood: 4, stone: 2, ore: 0, tools: 0, knowledge: 0,
});

// Terrain types that may host a settlement centre (mountains and water may not).
export const FOUNDABLE_TERRAIN                     = Object.freeze(['plain', 'forest', 'hill']);

// Base output per tile per season, before seasonal modifiers.
// Food: plain scales with fertility (0..100) / 20; forest with fertility / 40.
// Water is a fishing source independent of fertility.
                                                                                    
export const FERTILITY_FOOD_DIVISOR                                             = Object.freeze({plain: 20, forest: 40});
export const TERRAIN_YIELD                                   = Object.freeze({
  water: Object.freeze({food: 2}),
  plain: Object.freeze({}),
  forest: Object.freeze({wood: 2}),
  hill: Object.freeze({stone: 1, ore: 1}),
  mountain: Object.freeze({stone: 1, ore: 2}),
});

// Seasonal modifiers (percent) applied to tile output, indexed by tile climate and season.
export const FOOD_SEASON                                               = Object.freeze({
  temperate: Object.freeze([100, 120, 100, 40]),
  dry: Object.freeze([110, 70, 90, 60]),
  cold: Object.freeze([60, 110, 70, 20]),
});
export const MATERIAL_SEASON                                               = Object.freeze({
  temperate: Object.freeze([100, 100, 100, 80]),
  dry: Object.freeze([100, 100, 100, 100]),
  cold: Object.freeze([100, 100, 100, 50]),
});

// Food demand per person per season (percent of one ration), indexed by settlement climate.
export const RATION_SEASON                                               = Object.freeze({
  temperate: Object.freeze([100, 100, 100, 120]),
  dry: Object.freeze([100, 110, 100, 100]),
  cold: Object.freeze([100, 100, 110, 150]),
});

// Units of output per assigned labour unit per season.
export const LABOR_RATE                                     = Object.freeze({
  food: 2, wood: 1, stone: 1, ore: 1, tools: 0, knowledge: 1,
});

// Labour allocation shares per priority. Floor division gives each share its
// integer labour; the leftover units go to the priority's lead resource so a
// small settlement still expresses its chosen priority.
export const PRIORITY_SHARES                                                                          = Object.freeze({
  food: Object.freeze({food: 3, wood: 1}),
  growth: Object.freeze({food: 2, stone: 2}),
  industry: Object.freeze({food: 1, wood: 1, stone: 1, ore: 1}),
  knowledge: Object.freeze({food: 2, knowledge: 2}),
});
export const PRIORITY_LEAD                                       = Object.freeze({
  food: 'food',
  growth: 'food',
  industry: 'wood',
  knowledge: 'knowledge',
});

// Labour available from population. M1 simplification: every resident works.
// Labour is the constraint on output; land potential is the other constraint.
export function laborFor(population        )         {
  return population;
}

// Growth: only growth priority adds a resident, and only with spare housing and a food reserve.
// Growth requires food stock after consumption of at least population + margin.
export const GROWTH_FOOD_MARGIN = 2;
// Housing construction: growth priority spends this much stone per added housing unit.
export const HOUSING_STONE_COST = 2;
export const HOUSING_BUFFER = 4; // construct only while housing < population + buffer.
// Tools workshop: industry priority converts ore and wood into tools.
export const WORKSHOP_LABOR_DIVISOR = 2;
export const WORKSHOP_INPUT_COST = 1;

// Early Town milestone thresholds (checked for any settlement).
export const EARLY_TOWN = Object.freeze({
  population: 8,
  housing: 8,
  food: 6,
  tools: 2,
});
