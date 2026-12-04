// Paired Casting: a private, opt-in progression rule (pure). It is not emitted by the default build and is not wired into
// any campaign, save format or command yet. Research is paid from real knowledge after Commons and Guilds. A chosen
// Craft town may run one paired batch for one season: one ore and three timber become two tools with the same two
// labour units. Nothing is granted, and the rest of the town farms as on ordinary Craft. Refusals name the reason and
// leave the input untouched.
import {FARM_PER_WORKER, STORAGE_CAP, workersOf} from './depth.mjs';

export const PAIRED_CASTING_TECH = 'paired-casting';
export const PAIRED_CASTING_COST = 12;
export const PAIRED_CASTING_ORE = 1;
export const PAIRED_CASTING_TIMBER = 3;
export const PAIRED_CASTING_TOOLS = 2;
export const PAIRED_CASTING_LABOUR = 2;

                                                                                                 
                            
                                                                                          
                                          

/** Pays the real knowledge cost once. Needs Commons and Guilds. Refuses double research and short knowledge. */
export function researchPairedCasting(facts                     )                 {
  const refuse = (reason        ) => Object.freeze({ok: false         , reason});
  if (!Number.isSafeInteger(facts.knowledge) || facts.knowledge < 0) return refuse('Knowledge is malformed.');
  if (facts.technologies.includes(PAIRED_CASTING_TECH)) return refuse('Paired Casting is already researched.');
  if (!facts.technologies.includes('commons') || !facts.technologies.includes('guilds')) return refuse('Paired Casting needs Commons and Guilds.');
  if (facts.knowledge < PAIRED_CASTING_COST) return refuse(`Paired Casting costs ${PAIRED_CASTING_COST} knowledge; you have ${facts.knowledge}.`);
  return Object.freeze({ok: true         , knowledge: facts.knowledge - PAIRED_CASTING_COST, cost: PAIRED_CASTING_COST,
    technologies: Object.freeze([...facts.technologies, PAIRED_CASTING_TECH])});
}

                                                                                                                                   
                                                                                 
                         
                                                                                                             
                                                         
                                          

/** The exact batch for one chosen Craft town. Potential food is the town's own bounded farming potential this season. */
export function pairedBatchPlan(town                 , potentialFood        , researched         )              {
  const refuse = (reason        ) => Object.freeze({ok: false         , reason});
  if (!researched) return refuse('Research Paired Casting first.');
  if (town.focus !== 'craft') return refuse('Choose a town on Craft focus.');
  if(town.guardMeals===true)return refuse('Turn off the workshop meal reserve to use Paired Casting.');
  const people = town.youth + town.adults + town.elders;
  if (people <= 0) return refuse('This town has no people.');
  const workers = workersOf(town);
  if (workers < PAIRED_CASTING_LABOUR) return refuse('A paired batch needs two workers.');
  if (town.stocks.ore < PAIRED_CASTING_ORE) return refuse('A paired batch needs one ore.');
  if (town.stocks.timber < PAIRED_CASTING_TIMBER) return refuse('A paired batch needs three timber.');
  if (town.stocks.tools + PAIRED_CASTING_TOOLS > STORAGE_CAP) return refuse('The tools would exceed storage.');
  const farmFood = Math.min((workers - PAIRED_CASTING_LABOUR) * FARM_PER_WORKER, potentialFood);
  return Object.freeze({ok: true         , consume: Object.freeze({ore: PAIRED_CASTING_ORE, timber: PAIRED_CASTING_TIMBER}),
    produce: Object.freeze({tools: PAIRED_CASTING_TOOLS}), labour: PAIRED_CASTING_LABOUR, workers, farmFood});
}
