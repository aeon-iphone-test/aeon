// Opt-in rival tax recovery (profile tax-recovery-v1). Pure and deterministic.
//
// The ordinary chooser raises a realm to High under hunger (set-tax high, motive food-reserve) and never lowers it again. In the
// standard 76129 S26 run realm 3 stays on High from S26 to S37 with no hunger, and its treasury grows while the engine's own
// stability terms are negative every close. This module adds one exit: set-tax standard, when the realm is on High and all of
// the following hold on committed state, with nothing hypothetical counted:
//   1. no current emergency: no living town is hungry, and the ordinary chooser proposes no food-reserve action this season;
//   2. food: every living town holds this season's meals in stock on hand. Next season's meals are not counted: they depend on
//      production that is not yet committed;
//   3. cash: treasury covers the queued programmes once each, plus one emergency granary reserve. Receipts are not assumed;
//   4. limits: at most one tax command per season, only when the proposal list has room under the chooser's limit, and never in
//      place of an emergency item.
// Its motive is `stability`, the existing valid motive. The command is legal only if the civic revision accepts it.
import {depthGeography} from '../engine/depth-geography.mjs';
import {demandOf} from './depth.mjs';
import {PROGRAM_COST, revise} from './region.mjs';
import {rivalRules} from './rival-era.mjs';
import {rivalMarketRules} from './rival-market-rules.mjs';

export const TAX_RECOVERY_POLICY = 'tax-recovery-v1'         ;
export const EMERGENCY_RESERVE = PROGRAM_COST.granary;

const peopleOf = (t                                                 ) => t.youth + t.adults + t.elders;

// The readiness test on committed state. Returns the first reason it fails, or null when the exit is ready.
// Obligations: the queue is the written programme obligation, counted once. A same-season programme proposal changes that
// obligation before settlement, so the exit defers until the queue is settled (no guessing of the changed obligation).
export function exitBlocker(world     , realm        , progress     , proposals                                           )                {
  const region = world.realms.find((r     ) => r.id === realm)?.state;
  if (!region) return 'no realm';
  // A dormant or despawned realm (no living town) is never commanded.
  const living = region.base.towns.filter((t     ) => peopleOf(t) > 0);
  if (living.length === 0) return 'no living towns';
  if (region.civic.tax !== 'high') return 'not on High';
  if (proposals.some(p => p.motive === 'food-reserve' || p.command.type === 'set-tax')) return 'an emergency or tax action is already proposed';
  // Any programme change proposed this season will change the queue that settles, and so its obligations. The exit waits for
  // the settled queue, so the cash test below is made against obligations that are actually approved and fixed.
  if (proposals.some(p => p.command.type === 'set-programs')) return 'a programme change is proposed this season; the exit waits for the settled queue';
  if (living.some((t     ) => t.warnings.includes('hunger'))) return 'hunger';
  // This season's meals must be on hand in stock. Next season's meals depend on production not yet committed, so they are not counted.
  const season = depthGeography.season(world.turn);
  if (living.some((t     ) => t.stocks.food < demandOf(peopleOf(t), season))) return 'this season\x27s meals are not on hand';
  const queued = [...new Set        (region.civic.priorities)].reduce((n, p) => n + (PROGRAM_COST       )[p], 0);
  if (region.civic.treasury < queued + EMERGENCY_RESERVE) return 'treasury below queued programmes and the emergency reserve';
  return null;
}

// Wraps a chooser. The exit is appended only when it is ready, legal, under the limit, and it is the only tax item.
export function withTaxRecovery                                          (chooser                                                                        ) {
  return (world     , realm     , progress     , limit        )               => {
    const base = chooser(world, realm, progress, limit);
    if (base.length >= limit) return base;
    if (exitBlocker(world, realm, progress, base) !== null) return base;
    const region = world.realms.find((r     ) => r.id === realm).state;
    const command = {type: 'set-tax', band: 'standard'};
    const revised = revise(region.civic, command       );
    if ('reason' in revised) return base;
    if (rivalRules.gateRivalCommand(progress, command       ) !== undefined) return base;
    return Object.freeze([...base, Object.freeze({command, motive: 'stability'})     ]);
  };
}

// The opt-in rule set: the ordinary market rules with the tax exit applied to their proposals.
export const taxRecoveryRivalRules = Object.freeze({
  ...rivalMarketRules,
  chooseRivalProposals: withTaxRecovery(rivalMarketRules.chooseRivalProposals       ),
});
