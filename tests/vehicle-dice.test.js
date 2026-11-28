import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { GameState } from '../src/game/GameState.js';

function newGame() {
  const state = new GameState({ seed: 47 });
  state.setupGame([{ profileIndex: 5 }, { profileIndex: 6 }], 10000);
  return state;
}

describe('vehicle dice through the normal roll command', () => {
  it.each([['WALK', 1], ['MOTOR', 2], ['CAR', 3], ['ENGINEER', 3]])(
    'uses the dice for %s when an old save selected a different count', (vehicle, count) => {
      const snapshot = newGame().createSnapshot();
      Object.assign(snapshot.players[0], { vehicle, selectedDiceCount: count === 1 ? 3 : 1 });
      const state = new GameState();
      state.restoreSnapshot(snapshot);
      const engine = new GameEngine(state);
      const randomBefore = state.rng.exportState();
      const command = (type, payload) => engine.execute({ type, playerId: 0, payload });
      expect(command('SELECT_DICE_COUNT', { count: count === 1 ? 2 : 1 }).success).toBe(false);
      expect(state.rng.exportState()).toEqual(randomBefore);
      const roll = command('ROLL_DICE');
      expect(roll.dice).toHaveLength(count);
      expect(roll.steps).toBe(roll.dice.reduce((a, b) => a + b, 0));
    }
  );

  it('changes dice immediately when a vehicle is equipped and preserves a one-step movement limit', () => {
    const state = newGame();
    const player = state.getCurrentPlayer();
    player.items.push('CAR');
    const engine = new GameEngine(state);
    expect(engine.execute({ type: 'USE_ITEM', playerId: player.id, payload: { itemId: 'CAR' } }).success).toBe(true);
    player.moveLimitThisTurn = 1;
    const roll = engine.execute({ type: 'ROLL_DICE', playerId: player.id });
    expect(roll.dice).toHaveLength(3);
    expect(roll.steps).toBe(1);
  });
});
