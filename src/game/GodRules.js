import { propertyLimit } from './GameRules.js';
import { GODS } from './ContentRegistry.js';

export const GOD_RULES = Object.freeze(Object.fromEntries(GODS.map(god => [god.id, Object.freeze({
  ...god,
  icon: {
    FORTUNE: '🧧', GREAT_FORTUNE: '💰', LUCK: '🌟', EARTH: '⛰️',
    MISFORTUNE: '👻', BAD: '📉', ANGEL: '👼', DEMON: '😈'
  }[god.id],
  tone: god.tone === 'BAD' ? 'danger' : 'gold'
})])));

const LEGACY_TYPES = { SMALL_FORTUNE: 'FORTUNE', GREAT_POOR: 'MISFORTUNE', SMALL_POOR: 'MISFORTUNE' };

export function getGodRule(godType) {
  return GOD_RULES[LEGACY_TYPES[godType] || godType] || null;
}

export function getGodDuration(player, godType) {
  const rule = getGodRule(godType);
  const days = rule?.days ?? 0;
  if (player?.skillName === '甜心庇佑' && rule?.tone === 'danger') return Math.ceil(days / 2);
  if (player?.skillName === '石油大亨' && rule?.tone === 'gold') return days + 1;
  return days;
}

export function detachGod(player) {
  player.godType = null;
  player.godTurns = 0;
}

export function attachGod(player, type) {
  const rule = getGodRule(type);
  if (!player || !rule) return null;
  const previousGodType = player.godType;
  player.godType = rule.id;
  // Keep the V11 field name. Each remaining unit now expires at the end of a calendar day.
  player.godTurns = getGodDuration(player, rule.id);
  return { previousGodType, godType: rule.id, duration: player.godTurns, rule };
}

export function restorePossession(player) {
  const rule = getGodRule(player.godType);
  if (!rule || !Number.isSafeInteger(player.godTurns) || player.godTurns <= 0) detachGod(player);
  else player.godType = rule.id;
  return player;
}

export function spiritRent(amount, godType) {
  const multiplier = getGodRule(godType)?.rentMultiplier ?? 1;
  return Math.round(amount * multiplier);
}

export function finishPossessionDay(state) {
  for (const player of state.players) {
    if (!player.godType || player.isBankrupt) continue;
    const rule = getGodRule(player.godType);
    if (rule.dailyIncome) {
      player.cash += rule.dailyIncome;
      state.pendingDomainEvents.push({ type: 'GOD_DAY_INCOME', playerId: player.id, godType: rule.id, amount: rule.dailyIncome });
    }
    if (--player.godTurns > 0) continue;
    if (rule.nextType) {
      const next = attachGod(player, rule.nextType);
      state.addLog(`✨ ${player.name} 的${rule.name}化为${next.rule.name}，将相伴 ${next.duration} 天。`, next.rule.tone);
      state.pendingDomainEvents.push({ type: 'GOD_TRANSFORMED', playerId: player.id, previousGodType: rule.id, status: next.godType, duration: next.duration });
    } else {
      detachGod(player);
      state.addLog(`🌫️ ${rule.name} 离开了 ${player.name}。`, 'accent');
      state.pendingDomainEvents.push({ type: 'GOD_DEPARTED', playerId: player.id, godType: rule.id, name: rule.name });
    }
  }
}

export function applyPassingSpirit(state, player, tileId) {
  const property = state.propertyManager.getProperty(tileId);
  if (property?.owner !== player.id || property.isMortgaged || property.buildingType !== 'RESIDENTIAL') return null;
  if (player.godType === 'ANGEL' && property.level < propertyLimit('RESIDENTIAL', state.mapId)) property.level++;
  else if (player.godType === 'DEMON' && property.level > 0) property.level--;
  else return null;
  state.assetRevision++;
  const rule = getGodRule(player.godType);
  state.addLog(`${rule.name}经过${state.getTile(tileId).name}，房屋现在为 ${property.level} 级。`, rule.tone);
  return { type: 'PROPERTY_CHANGED', tileId, ownerId: player.id, level: property.level };
}

export function spiritRollSteps(player, steps) {
  return player.godType === 'BAD' ? Math.ceil(steps / 2) : steps;
}
