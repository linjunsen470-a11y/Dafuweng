import { expect, it } from 'vitest';
import * as THREE from 'three';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';
import { GameState } from '../../src/game/GameState.js';

it('refreshes the street ribbons on a fresh board and only links homes contributing to the same rent', () => {
  const state = new GameState({ seed: 673 });
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }], 20000, { mapId: 'grand-bay' });
  const board = Object.assign(Object.create(BoardBuilder.prototype), {
    scene3D: { scene: new THREE.Scene() },
    buildingMeshes: new Map()
  });
  const manager = state.propertyManager;
  board.syncStreetLinks(state);
  expect(board.streetBands.children).toHaveLength(0);

  for (const id of [1, 3, 6, 8]) {
    const model = new THREE.Group();
    model.position.set(id, 0, 0);
    board.buildingMeshes.set(id, model);
    manager.buyProperty(id, id === 8 ? 1 : 0);
    if (id !== 3) manager.upgradeProperty(id);
  }
  board.syncStreetLinks(state);
  expect(board.streetBands.children).toHaveLength(1);

  const previousBands = board.streetBands;
  manager.getProperty(6).isMortgaged = true;
  board.syncStreetLinks(state);
  expect(board.streetBands.children).toHaveLength(0);
  expect(previousBands.parent).toBeNull();
});
