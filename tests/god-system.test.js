import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { GOD_RULES, attachGod, getGodDuration } from '../src/game/GodRules.js';

function setup() {
  const state = new GameState({ seed: 4411 });
  state.setupGame([
    { profileIndex: 0, name: '小满', isAI: false },
    { profileIndex: 1, name: '田野', isAI: true }
  ], 20000, { mapId: 'city-loop' });
  state.eventManager.setRandomSource(() => 1);
  return { state, engine: new GameEngine(state), player: state.players[0], other: state.players[1] };
}

function endDay(engine) {
  engine.state.phase = 'LANDING_ACTION';
  const result = engine.execute({ type: 'END_TURN' });
  expect(result.success).toBe(true);
  return result.events;
}

function stepFrom(engine, tileId) {
  const state = engine.state;
  state.getCurrentPlayer().currentTile = tileId;
  state.phase = 'ROLLING';
  expect(engine.execute({ type: 'BEGIN_MOVE', payload: { steps: 1 } }).success).toBe(true);
  return engine.execute({ type: 'ADVANCE_MOVE' });
}

describe('possession on the main-game calendar', () => {
  it('defines eight spirits and keeps character adjustments when replacing an attachment', () => {
    const { player } = setup();
    expect(Object.values(GOD_RULES)).toHaveLength(8);
    expect(new Set(Object.values(GOD_RULES).map(rule => rule.name)).size).toBe(8);
    player.skillName = '甜心庇佑';
    expect(getGodDuration(player, 'MISFORTUNE')).toBe(3);
    expect(attachGod(player, 'MISFORTUNE')).toMatchObject({ previousGodType: null, duration: 3 });
    expect(attachGod(player, 'ANGEL')).toMatchObject({ previousGodType: 'MISFORTUNE', duration: 6 });
  });

  it('counts every player day, including skipped days, then transforms and departs exactly once', () => {
    const { state, engine, player, other } = setup();
    attachGod(player, 'GREAT_FORTUNE');
    attachGod(other, 'MISFORTUNE');
    other.hospitalTurns = 1;
    const cash = player.cash;
    const events = endDay(engine);
    expect(state.calendar.day).toBe(3);
    expect(state.getCurrentPlayer().id).toBe(player.id);
    expect([player.godTurns, other.godTurns]).toEqual([3, 3]);
    expect(player.cash).toBe(cash + 170);
    for (let i = 0; i < 3; i++) events.push(...endDay(engine));
    expect(events.filter(event => event.type === 'GOD_DAY_INCOME').map(event => event.amount)).toEqual([85, 85, 85, 85, 85]);
    expect(events.filter(event => event.type === 'GOD_TRANSFORMED')).toEqual([
      expect.objectContaining({ playerId: player.id, previousGodType: 'GREAT_FORTUNE', status: 'FORTUNE', duration: 5 }),
      expect.objectContaining({ playerId: other.id, previousGodType: 'MISFORTUNE', status: 'DEMON', duration: 5 })
    ]);
    expect([player.godTurns, other.godTurns]).toEqual([5, 5]);
    const later = [];
    for (let i = 0; i < 6; i++) later.push(...endDay(engine));
    expect(later.filter(event => event.type === 'GOD_DEPARTED').map(event => event.playerId)).toEqual([player.id, other.id]);
    expect(later.some(event => event.type === 'GOD_DAY_INCOME')).toBe(false);
    expect(player).toMatchObject({ godType: null, godTurns: 0 });
    expect(other).toMatchObject({ godType: null, godTurns: 0 });
  });

  it('applies different rent and cash modifiers to the visitor', () => {
    const { state, engine, player, other } = setup();
    other.skillName = '';
    state.propertyManager.buyProperty(1, other.id);
    const base = state.propertyManager.calculateToll(1, state.newsEffect, state.priceIndex, player);
    attachGod(player, 'GREAT_FORTUNE');
    expect(engine.settleRent(player, 1)).toMatchObject({ type: 'RENT_WAIVED', amount: 0 });
    attachGod(player, 'MISFORTUNE');
    expect(engine.settleRent(player, 1).amount).toBe(Math.round(base * 1.35));
    attachGod(player, 'FORTUNE');
    expect(engine.settleRent(player, 1).amount).toBe(Math.round(base * 0.75));
    state.eventManager.drawChanceCard = () => ({ title: '奖金', amount: 1000, isGain: true });
    expect(engine.resolveSpecialLanding(player, 4)).toMatchObject({ type: 'CASH_GAINED', amount: 1200, amplifiedByGod: true });
  });

  it('uses the player-funded purchase and upgrade quotes for each builder spirit', () => {
    const { state, engine, player } = setup();
    const earth = engine.resolveSpecialLanding(player, 14);
    expect(earth).toMatchObject({ status: 'EARTH', duration: 6 });
    const before = player.cash;
    expect(engine.purchaseProperty(player, 1)).toMatchObject({ success: true, cost: 510 });
    expect(player.cash).toBe(before - 510);
    const upgrade = engine.getPropertyActionCost(player, 1, 'UPGRADE');
    player.cards = ['FORTUNE_GOD'];
    expect(engine.execute({ type: 'USE_CARD', payload: { cardId: 'FORTUNE_GOD' } }).success).toBe(true);
    expect(player).toMatchObject({ godType: 'LUCK', godTurns: 6 });
    expect(engine.upgradeProperty(player, 1).cost).toBe(Math.round(upgrade * 0.7));
  });

  it('only adjusts a passing host’s own unmortgaged residential buildings', () => {
    const { state, engine, player, other } = setup();
    const manager = state.propertyManager;
    manager.buyProperty(1, player.id);
    manager.buyProperty(3, other.id);
    manager.buyProperty(5, player.id);
    manager.getProperty(5).isMortgaged = true;
    manager.buyProperty(19, player.id, 'MALL');
    attachGod(player, 'ANGEL');
    for (const start of [0, 2, 4, 6, 18]) stepFrom(engine, start);
    expect([1, 3, 5, 7, 19].map(id => manager.getProperty(id).level)).toEqual([1, 0, 0, 0, 0]);
    expect(manager.getProperty(7).owner).toBeNull();
    manager.upgradeProperty(3);
    attachGod(player, 'DEMON');
    stepFrom(engine, 0);
    stepFrom(engine, 2);
    expect(manager.getProperty(1).level).toBe(0);
    expect(manager.getProperty(3).level).toBe(1);
  });

  it('preserves coupons during a bad attachment and applies its roll and construction restrictions', () => {
    const { state, engine, player } = setup();
    const points = player.cardPoints;
    attachGod(player, 'BAD');
    player.cards = ['REMOTE_DICE'];
    expect(engine.execute({ type: 'USE_CARD', payload: { cardId: 'REMOTE_DICE', value: 5 } }))
      .toMatchObject({ success: true, followUp: { steps: 3 } });
    state.phase = 'PRE_ROLL_ACTION';
    const roll = engine.execute({ type: 'ROLL_DICE' });
    expect(roll.success).toBe(true);
    expect(roll.steps).toBe(Math.ceil(roll.dice[0] / 2));
    expect(engine.purchaseProperty(player, 1).success).toBe(false);
    state.propertyManager.buyProperty(1, player.id);
    expect(engine.upgradeProperty(player, 1).success).toBe(false);
    endDay(engine);
    expect(player.cardPoints).toBe(points);
  });

  it.each([9, 11])('continues a V%i save without activating old roaming pieces or transferring between players', version => {
    const { state } = setup();
    const snapshot = state.createSnapshot();
    snapshot.version = version;
    snapshot.boardGods = [{ id: 'old-piece', type: 'BAD', tileId: 1, direction: 1 }];
    Object.assign(snapshot.players[0], { currentTile: 0, godType: 'GREAT_FORTUNE', godTurns: 2 });
    snapshot.players[1].currentTile = 1;
    const restored = new GameState({ seed: 1 });
    restored.restoreSnapshot(snapshot);
    const engine = new GameEngine(restored);
    const [player, other] = restored.players;
    expect(restored.boardGods).toEqual([]);
    expect(stepFrom(engine, 0).success).toBe(true);
    expect(player.currentTile).toBe(other.currentTile);
    expect(player).toMatchObject({ godType: 'GREAT_FORTUNE', godTurns: 2 });
    expect(other.godType).toBeNull();
    endDay(engine);
    expect(restored.createSnapshot()).toMatchObject({ version: 11, boardGods: [] });
    expect(player.godTurns).toBe(1);
  });
});
