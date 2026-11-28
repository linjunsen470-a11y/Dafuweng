import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { CARDS, cardManager } from '../src/game/CardManager.js';
import { PLAYER_PROFILES, TileType } from '../src/game/BoardData.js';
import { MAP_DEFINITIONS, TAIWAN_MAP } from '../src/game/MapData.js';
import { GameSimulator } from '../src/game/GameSimulator.js';

describe('P0 Features Validation', () => {
  it('has 32 card definitions and 16 player profiles', () => {
    expect(CARDS).toHaveLength(32);
    expect(PLAYER_PROFILES).toHaveLength(16);
    expect(MAP_DEFINITIONS).toHaveLength(5);
    expect(TAIWAN_MAP.tiles).toHaveLength(40);
  });

  it('keeps calendar prices stable as rounds advance without growth', () => {
    const state = new GameState({ seed: 42 });
    state.round = 21;
    expect(state.priceIndex).toBe(1);
  });

  it('restores a five-storey save and charges for the new sixth storey', () => {
    const state = new GameState({ seed: 42 });
    state.setupGame([
      { profileIndex: 0, name: '林小满', isAI: false },
      { profileIndex: 1, name: '顾田野', isAI: true }
    ]);
    state.propertyManager.buyProperty(1, 0);

    for (let level = 1; level <= 5; level++) {
      const result = state.propertyManager.upgradeProperty(1);
      expect(result).toBe(true);
    }
    const prop = state.propertyManager.getProperty(1);
    expect(prop.level).toBe(5);
    const restored = new GameState();
    restored.restoreSnapshot(state.createSnapshot());
    expect(restored.propertyManager.getProperty(1)).toMatchObject({owner:0, level:5});
    const engine = new GameEngine(restored);
    const player = restored.players[0];
    player.currentTile = 1;
    restored.phase = 'LANDING_ACTION';
    const cash = player.cash;
    const upgrade = engine.execute({ type: 'UPGRADE_PROPERTY', playerId: player.id, payload: { tileId: 1 } });
    expect(upgrade).toMatchObject({ success: true, level: 6, cost: 1275 });
    expect(player.cash).toBe(cash - 1275);
    expect(restored.propertyManager.calculateToll(1)).toBe(4000);
    expect(engine.upgradeProperty(player, 1).success).toBe(false);
    expect(restored.propertyManager.demolishProperty(1)).toBe(true);
    expect(restored.propertyManager.calculateToll(1)).toBe(3100);
  });

  it('runs 20 games on Taiwan map with 4 players and 30 cards without error', () => {
    for (let i = 0; i < 20; i++) {
      const sim = new GameSimulator({
        seed: 5000 + i,
        mapId: 'taiwan-loop',
        maxRounds: 30
      });
      const summary = sim.run();
      expect(summary.winnerId).toBeTypeOf('number');
      expect(summary.rankings.length).toBeGreaterThanOrEqual(1);
    }
  });
});
