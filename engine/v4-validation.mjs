                                                            
import {RESEARCH, SCENARIOS, TECHNOLOGIES} from '../m5-contracts.mjs';
                                                                                                        
import {MAX_SIDE, record, requireValid} from './validation.mjs';
import {plainArray} from './v2-validation.mjs';
import {legalActionV3, validateCommandV3, validateEventsV3, validateStateV3, validateTransitionV3} from './v3-validation.mjs';

const stateKeys = ['contract', 'rulesVersion', 'config', 'revision', 'tick', 'tiles', 'settlements', 'civilizations',
  'objective', 'network', 'politics', 'campaign'];
const eras = ['foundation', 'agrarian', 'industrial']         ;

export function scenarioId(value         )                    {
  return SCENARIOS.some(scenario => scenario === value);
}

function technologyId(value         )                      {
  return TECHNOLOGIES.some(technology => technology === value);
}

function eraId(value         )                       {
  return eras.some(era => era === value);
}

function townId(value         )                  {
  return typeof value === 'string' && value.length <= 128 && value.trim().length > 0;
}

function projectV3({campaign: _campaign, ...state}         )          {
  return {...state, rulesVersion: 3};
}

function inheritedCommand(command           )                       {
  return command.kind !== 'research' && command.kind !== 'advance-era';
}

export function validateCommandV4(value         )                             {
  record(value, ['kind'], ['town', 'technology', 'charter', 'tile', 'from', 'to', 'resource', 'road', 'name', 'settlement', 'priority']);
  switch (value.kind) {
    case 'research':
      record(value, ['kind', 'town', 'technology']);
      requireValid(townId(value.town) && technologyId(value.technology), 'Invalid research command.');
      return;
    case 'advance-era':
      record(value, ['kind', 'town']);
      requireValid(townId(value.town), 'Invalid era command.');
      return;
    default:
      validateCommandV3(value);
  }
}

export function validateStateV4(value         )                           {
  record(value, stateKeys);
  requireValid(value.rulesVersion === 4, 'Unsupported state rules version.');
  const state = value                      ;
  validateStateV3(projectV3(state));
  // An empty-tail restore must not admit towns that the campaign rules cannot play.
  for (const town of state.settlements) {
    requireValid(town.population >= 1 && town.population <= town.housing, 'Invalid campaign town population or housing.');
  }
  const {campaign} = state;
  record(campaign, ['scenario', 'era', 'technologies', 'objective']);
  requireValid(scenarioId(campaign.scenario) && eraId(campaign.era) &&
    (campaign.objective === 'prosper' || campaign.objective === 'achieved'), 'Invalid campaign status.');
  plainArray(campaign.technologies, TECHNOLOGIES.length);
  const unlocked = new Set            ();
  const era = eras.indexOf(campaign.era);
  for (const technology of campaign.technologies) {
    requireValid(technologyId(technology) && !unlocked.has(technology) &&
      eras.indexOf(RESEARCH[technology].era) <= era, 'Invalid or duplicate technology.');
    unlocked.add(technology);
  }
  for (const prerequisite of eras.slice(0, era)) {
    requireValid([...unlocked].some(technology => RESEARCH[technology].era === prerequisite), 'Missing prior-era technology.');
  }
  requireValid(campaign.objective !== 'achieved' ||
    (campaign.era === 'industrial' && unlocked.has('logistics') && state.politics.objective === 'achieved'),
    'Invalid achieved campaign.');
  const player = state.civilizations.find(civilization => civilization.id === 'player');
  requireValid(!player || (eraId(player.era) && eras.indexOf(player.era) <= era), 'Invalid player era mirror.');
}

export function legalActionV4(state         , command           )          {
  if (inheritedCommand(command)) return legalActionV3(projectV3(state), command);
  if (!state.settlements.some(town => town.id === command.town)) return false;
  const {era, technologies} = state.campaign;
  if (command.kind === 'research') {
    return !technologies.includes(command.technology) && eras.indexOf(RESEARCH[command.technology].era) <= eras.indexOf(era);
  }
  return era !== 'industrial' && technologies.some(technology => RESEARCH[technology].era === era);
}

export function validateTransitionV4(previous         , next         , command           )       {
  const inherited = inheritedCommand(command);
  // A campaign command leaves V3 politics unchanged and cannot alter route topology.
  validateTransitionV3(projectV3(previous), projectV3(next), inherited ? command : {kind: 'advance'});
  if (!inherited) {
    const sites = new Map(next.settlements.map(town => [town.id, town.tile]));
    const roads = new Map(next.network.roads.map(road => [road.id, road]));
    const ledger = Object.entries(previous.network.deliveredOre);
    requireValid(next.tiles.every(tile => tile.owner === previous.tiles[tile.id].owner) &&
      sites.size === previous.settlements.length && previous.settlements.every(town => sites.get(town.id) === town.tile) &&
      previous.network.roads.every(road => roads.get(road.id)?.lastSent === road.lastSent) &&
      ledger.length === Object.keys(next.network.deliveredOre).length &&
      ledger.every(([id, count]) => Object.hasOwn(next.network.deliveredOre, id) && next.network.deliveredOre[id] === count) &&
      next.network.goal === previous.network.goal && next.objective === previous.objective,
      'Campaign action changed inherited territory, network, or goals.');
  }
  const before = previous.campaign;
  const after = next.campaign;
  const advancingEra = command.kind === 'advance-era';
  requireValid(after.scenario === before.scenario &&
    after.era === eras[eras.indexOf(before.era) + Number(advancingEra)], 'Invalid scenario or era transition.');
  const researching = command.kind === 'research';
  requireValid(after.technologies.length === before.technologies.length + Number(researching) &&
    before.technologies.every(technology => after.technologies.includes(technology)) &&
    (!researching || after.technologies.includes(command.technology)), 'Invalid technology transition.');
  requireValid(before.objective !== 'achieved' || after.objective === 'achieved', 'Campaign achievement cannot be revoked.');

  const civilizations = new Map(next.civilizations.map(civilization => [civilization.id, civilization]));
  requireValid(civilizations.size === previous.civilizations.length, 'Unexpected civilization change.');
  for (const civilization of previous.civilizations) {
    const current = civilizations.get(civilization.id);
    requireValid(current && (current.era === civilization.era ||
      (advancingEra && current.id === 'player' && current.era === after.era)), 'Unexpected civilization era change.');
  }
}

export function validateEventsV4(value         , previous         , state         , tick        , command           )                                      {
  plainArray(value, MAX_SIDE ** 2 * 12 + 64);
  const inherited = [];
  const towns = new Set(state.settlements.map(town => town.id));
  let achievements = 0;
  for (const event of value) {
    record(event, ['kind', 'tick'], ['technology', 'era', 'charter', 'town', 'tile', 'trust', 'action',
      'road', 'from', 'to', 'resource', 'amount', 'people', 'settlement', 'delta']);
    requireValid(event.tick === tick, 'Invalid event tick.');
    switch (event.kind) {
      case 'technology':
        record(event, ['kind', 'tick', 'town', 'technology']);
        requireValid(command.kind === 'research' && event.town === command.town &&
          event.technology === command.technology, 'Invalid technology event.');
        break;
      case 'era':
        record(event, ['kind', 'tick', 'town', 'era']);
        requireValid(command.kind === 'advance-era' && event.town === command.town &&
          event.era === state.campaign.era, 'Invalid era event.');
        break;
      case 'campaign-achieved':
        record(event, ['kind', 'tick', 'town']);
        requireValid(townId(event.town) && towns.has(event.town), 'Invalid campaign achievement town.');
        achievements++;
        break;
      default:
        inherited.push(event);
    }
  }
  requireValid(achievements === Number(previous.campaign.objective !== 'achieved' && state.campaign.objective === 'achieved'),
    'Expected exactly one event for a new campaign achievement.');
  validateEventsV3(inherited, projectV3(state), tick, inheritedCommand(command) ? command : {kind: 'advance'});
}
