// Adapter between StateV2 (v1 fields plus network) and the pure v1 rules.
// v1 rules see a rulesVersion 1 view with no network; v1 results are re-wrapped as v2.
                                                   
                                                             

export function toV1(state         )            {
  return Object.freeze({
    contract: state.contract,
    rulesVersion: 1         ,
    config: state.config,
    revision: state.revision,
    tick: state.tick,
    objective: state.objective,
    tiles: state.tiles,
    settlements: state.settlements,
    civilizations: state.civilizations,
  });
}

export function fromV1(v1           , network         )          {
  return Object.freeze({...v1, rulesVersion: 2         , network});
}
