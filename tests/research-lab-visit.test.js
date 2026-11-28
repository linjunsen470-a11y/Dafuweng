// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { GameState } from '../src/game/GameState.js';
import { ResearchLabUI } from '../src/ui/ResearchLabUI.js';

afterEach(() => document.body.replaceChildren());

it('lets the visiting owner spend cash to expand a lab instead of starting research', async () => {
  const state = new GameState({ seed: 43 });
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }], 20000, { mapId: 'fortune-crossroads' });
  const engine = new GameEngine(state);
  const player = state.players[0];
  const tileId = 18;
  state.phase = 'LANDING_ACTION';
  player.currentTile = tileId;
  state.propertyManager.buyProperty(tileId, player.id, 'LAB');

  const decision = new ResearchLabUI().choose({ player, engine, tileId });
  const cost = engine.getPropertyActionCost(player, tileId, 'UPGRADE');
  const expand = document.querySelector('.research-expand');
  expect(expand.textContent).toContain(cost.toLocaleString());
  expand.click();
  const command = await decision;
  expect(engine.execute(command)).toMatchObject({ type: 'PROPERTY_UPGRADED', level: 1, cost });
  expect(state.researchTasks).toHaveLength(0);
});
