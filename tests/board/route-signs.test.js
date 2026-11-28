// @vitest-environment happy-dom
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../../src/game/GameState.js';
import { GameEngine } from '../../src/game/GameEngine.js';
import { boardRouteChoices } from '../../src/ui/BoardRouteChoices.js';
import { BoardTargetPicker } from '../../src/ui/BoardTargetPicker.js';

function newGame(mapId, tileId, direction = 1) {
  const state = new GameState({ seed: 103 });
  state.setupGame([0, 1].map(profileIndex => ({ name: `玩家${profileIndex}`, profileIndex, isAI: false })), 30000, { mapId });
  const player = state.getCurrentPlayer();
  Object.assign(player, { currentTile: tileId, direction });
  state.roadEntities = [];
  return { state, player };
}

function preview(state, player, steps) {
  const options = state.mapRuntime.getNextOptions(player.currentTile, player.direction);
  return boardRouteChoices(state, player, options, steps);
}

describe('human fork signs', () => {
  it.each([
    ['grand-bay', 12, 1], ['fortune-crossroads', 3, 1], ['island-fork', 7, 1],
    ['taiwan-loop', 9, 1], ['fortune-crossroads', 8, -1]
  ])('matches the actual next and landing tiles on %s from %i in direction %i', (map, tile, direction) => {
    const { state, player } = newGame(map, tile, direction);
    const choices = preview(state, player, 2);
    expect(choices.map(choice => choice.number)).toEqual([1, 2]);
    expect(new Set(choices.map(choice => choice.color)).size).toBe(2);
    if (map === 'grand-bay') expect(choices.map(choice => choice.label)).toEqual(['沿港置业街', '金帆内街']);
    for (const choice of choices) {
      const game = newGame(map, tile, direction);
      const engine = new GameEngine(game.state);
      engine.execute({ type: 'ROLL_DICE', playerId: game.player.id });
      engine.execute({ type: 'BEGIN_MOVE', playerId: game.player.id, payload: { steps: 2 } });
      const step = id => engine.execute({ type: 'ADVANCE_MOVE', playerId: game.player.id, payload: { nextTileId: id } });
      expect(step(choice.id).tileId).toBe(choice.id);
      if (map !== 'grand-bay') expect(choice.label).toBe(game.state.getTile(choice.id).name);
      const landing = step();
      expect(landing.type).toBe('MOVEMENT_FINISHED');
      expect(choice.detail).toContain(`预计落点 · ${game.state.getTile(landing.tileId).name}`);
    }
  });

  it('reports an early stop, a conditional landing after another fork and a single-lane turn', () => {
    const { state, player } = newGame('fortune-crossroads', 3);
    state.propertyManager.getProperty(4).hasObstacle = true;
    const [blocked, open] = preview(state, player, 9);
    expect(blocked.detail).toContain(`预计遇阻 · ${state.getTile(4).name} · 路障截停`);
    expect(open.detail).toContain('再选后可到');

    const city = newGame('city-loop', 0);
    const engine = new GameEngine(city.state);
    engine.execute({ type: 'ROLL_DICE', playerId: city.player.id });
    engine.execute({ type: 'BEGIN_MOVE', playerId: city.player.id, payload: { steps: 2 } });
    expect(engine.execute({ type: 'ADVANCE_MOVE', playerId: city.player.id }).tileId).toBe(1);
  });

  it('keeps the property quote when a vehicle passes a mechanical dog or picks up a timer', () => {
    const { state, player } = newGame('fortune-crossroads', 3);
    const dog = { id: 'test-dog', type: 'DOG', tileId: 4, data: {} };
    state.roadEntities.push(dog);
    expect(preview(state, player, 1)[0].detail).toContain('预计遇阻');
    for (const vehicle of ['MOTOR', 'CAR']) {
      player.vehicle = vehicle;
      expect(preview(state, player, 1)[0].detail).toContain('可购入');
    }
    dog.type = 'TIME_BOMB';
    player.vehicle = 'WALK';
    expect(preview(state, player, 1)[0].detail).toContain('可购入');
  });

  afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

  it('selects the signed tile and releases the marker textures and materials', async () => {
    const fillText = vi.fn();
    const ignore = () => {};
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      beginPath: ignore, arc: ignore, fill: ignore, stroke: ignore, fillText
    });
    document.body.innerHTML = '<div id="hud-layer"></div>';
    const { state, player } = newGame('fortune-crossroads', 3);
    const choices = preview(state, player, 2);
    const scene = new THREE.Scene();
    const positions = state.mapDefinition.tiles.map(tile => new THREE.Vector3(tile.position.x, 0, tile.position.z));
    const picker = new BoardTargetPicker({ scene, renderer: { domElement: document.createElement('canvas') } }, {
      tilePositions: positions, tileMeshes: []
    }, {});
    const selection = picker.choose(choices, false, positions[player.currentTile]);
    const buttons = [...document.querySelectorAll('.quay-route-choice')];
    const releases = [];
    for (const [index, choice] of choices.entries()) {
      const badge = scene.getObjectByName(`route-number-${choice.number}`);
      expect(badge?.isSprite).toBe(true);
      expect(badge.parent.position.x).toBe(positions[choice.id].x);
      expect(badge.parent.position.z).toBe(positions[choice.id].z);
      expect(badge.parent.material.color).toEqual(new THREE.Color(choice.color));
      expect(fillText).toHaveBeenCalledWith(String(choice.number), 48, 50);
      expect(buttons[index].style.getPropertyValue('--street-color')).toBe(choice.color);
      expect(buttons[index].getAttribute('aria-label')).toContain(choice.detail);
      for (const item of [badge.material.map, badge.material, badge.parent.material]) releases.push(vi.spyOn(item, 'dispose'));
    }
    buttons[1].click();
    await expect(selection).resolves.toBe(choices[1].id);
    expect(scene.children).toHaveLength(0);
    expect(document.querySelector('.board-target-bar')).toBeNull();
    expect(document.getElementById('hud-layer').inert).toBe(false);
    for (const dispose of releases) expect(dispose).toHaveBeenCalledOnce();
  });
});
