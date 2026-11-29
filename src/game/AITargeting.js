import { vehicleDiceCount } from './GameRules.js';
import { spiritRollSteps } from './GodRules.js';
import { hasChairmanPerk } from './CompanyRules.js';

function ally(state, actor, other) {
  return other.id === actor.id || (['TEAM', 'CHALLENGE'].includes(state.gameMode) && other.teamId === actor.teamId);
}

function canTravel(player) {
  return !player.isBankrupt && !player.hospitalTurns && !player.jailTurns && !player.hotelTurns && !player.hibernateTurns;
}

function reachableThisRoll(state, player, direction = player.direction || 1) {
  // The pre-roll item is selected before the AI uses its card.
  const mayUpgrade = player === state.getCurrentPlayer() && player.cards.includes('CAR_CARD');
  const maxDice = vehicleDiceCount(mayUpgrade ? 'CAR' : player.vehicle) * 6;
  const bonus = Number(hasChairmanPerk(state, player.id, 'TRANSIT'))
    + Number(player.vehicle !== 'WALK' && player.fuelBoostTurns > 0)
    + (player.skillName === '牛仔冲锋' ? 2 : 0);
  const limited = player === state.getCurrentPlayer() ? player.moveLimitThisTurn === 1 : player.turtleTurns > 0;
  const steps = limited ? 1 : spiritRollSteps(player, maxDice) + bonus;
  return state.mapRuntime.getReachable(player.currentTile, steps, [direction]);
}

function trapped(state, id) {
  const lot = state.propertyManager.getProperty(id);
  return lot?.hasObstacle || lot?.hasMine || state.roadEntities.some(entity =>
    entity.tileId === id && entity.data?.attachedPlayerId == null && ['MINE', 'BARRIER', 'TIME_BOMB'].includes(entity.type));
}

// Card traps and inventory traps are both consumed by the first entrant, including the owner.
export function chooseTrapTarget(state, actor, targets) {
  const friendlyRoute = new Set();
  const threat = new Map();
  for (const player of state.players.filter(canTravel)) {
    for (const { id, distance } of reachableThisRoll(state, player)) {
      if (ally(state, actor, player)) friendlyRoute.add(id);
      else threat.set(id, (threat.get(id) || 0) + 1 / distance);
    }
  }
  let best = null;
  for (const target of targets) {
    if (!threat.has(target.id) || friendlyRoute.has(target.id) || trapped(state, target.id)) continue;
    if (!best || threat.get(target.id) > threat.get(best.id)) best = target;
  }
  return best;
}

export function chooseBlastTarget(engine, actor, targets, radius) {
  const state = engine.state;
  const protectedTiles = new Set();
  const damage = new Map();
  for (const player of state.players.filter(p => !p.isBankrupt)) {
    if (ally(state, actor, player)) protectedTiles.add(player.currentTile);
    else if (!player.hospitalTurns) damage.set(player.currentTile, (damage.get(player.currentTile) || 0) + 100);
  }
  for (const [id, lot] of state.propertyManager.properties) {
    const owner = state.players[lot.owner];
    if (!owner || lot.level <= 0) continue;
    if (ally(state, actor, owner)) protectedTiles.add(id);
    else damage.set(id, (damage.get(id) || 0) + 20 * (radius === 2 ? lot.level : 1));
  }
  let best = null, bestScore = 0;
  for (const target of targets) {
    const area = engine.getAreaTiles(target.id, radius);
    if (area.some(id => protectedTiles.has(id))) continue;
    // With equal damage prefer the victim's tile over an empty neighbouring street.
    const score = area.reduce((sum, id) => sum + (damage.get(id) || 0), damage.has(target.id) ? 1 : 0);
    if (score > bestScore) {
      best = target;
      bestScore = score;
    }
  }
  return best;
}

export function chooseTurnAroundTarget(state, actor, targets) {
  for (const target of targets) {
    const player = state.players[target.id];
    if (!canTravel(player) || (player !== actor && ally(state, actor, player))) continue;
    const headsIntoTrap = direction => {
      const exits = state.mapRuntime.getNextOptions(player.currentTile, direction);
      return exits.length > 0 && exits.every(id => trapped(state, id));
    };
    const direction = player.direction || 1;
    if (player === actor) {
      if (headsIntoTrap(direction) && reachableThisRoll(state, player, -direction).every(({ id }) => !trapped(state, id))) return target;
    } else if (headsIntoTrap(-direction) && !headsIntoTrap(direction)) return target;
  }
  return null;
}
