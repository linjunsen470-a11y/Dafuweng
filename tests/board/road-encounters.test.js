import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';
import { GameEngine } from '../../src/game/GameEngine.js';
import { GameState } from '../../src/game/GameState.js';
import { pickBoardTarget } from '../../src/ui/BoardTarget.js';
import { describeMapTile } from '../../src/ui/MapTileDetails.js';

function boardAt(tileId) {
  const board = Object.create(BoardBuilder.prototype);
  board.scene3D = { scene: new THREE.Scene() };
  board.tilePositions = [];
  board.tilePositions[tileId] = new THREE.Vector3(12, .28, -4);
  board.roadEntityMeshes = new Map();
  return board;
}

it('uses distinct, pickable silhouettes for each roadside encounter with one draw call per token', () => {
  const board = boardAt(3);
  const footprints = [];
  for (const type of ['GIFT_BOX', 'COUPON_CHEST', 'DOG']) {
    board.setRoadEntityMesh(3, { id: type, type, tileId: 3 });
    const marker = board.roadEntityMeshes.get(3);
    expect(marker.isMesh).toBe(true);
    expect(marker.material.vertexColors).toBe(true);
    expect(marker.children).toHaveLength(0);
    const bounds = new THREE.Box3().setFromObject(marker);
    const size = bounds.getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(1);
    expect(Math.max(size.x, size.z)).toBeLessThan(2);
    footprints.push(size.toArray().join(','));
    const from = marker.position.clone().add(new THREE.Vector3(0, 3, 0));
    const ray = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0));
    expect(pickBoardTarget(ray, board, null, { players: [] })?.id).toBe(3);
  }
  expect(new Set(footprints).size).toBe(3);
});

it('keeps an unchanged model across HUD sync, releases it on pickup, and promotes a timer when art loads', () => {
  const board = boardAt(1);
  const dog = { id: 'dog1', type: 'DOG', tileId: 1 };
  board.setRoadEntityMesh(1, dog);
  const marker = board.roadEntityMeshes.get(1);
  const geometry = vi.spyOn(marker.geometry, 'dispose');
  const material = vi.spyOn(marker.material, 'dispose');
  const updated = { ...dog, expiresRound: 9 };
  board.setRoadEntityMesh(1, updated);
  expect(board.roadEntityMeshes.get(1)).toBe(marker);
  expect(marker.userData.entity).toBe(updated);
  board.setRoadEntityMesh(1, null);
  expect(board.roadEntityMeshes.size).toBe(0);
  expect(board.scene3D.scene.children).toHaveLength(0);
  expect(geometry).toHaveBeenCalledOnce();
  expect(material).toHaveBeenCalledOnce();

  const timer = { id: 'timer1', type: 'TIME_BOMB', tileId: 1 };
  board.setRoadEntityMesh(1, timer);
  const fallback = board.roadEntityMeshes.get(1);
  board.harborArt = { clone: () => new THREE.Group() };
  board.setRoadEntityMesh(1, timer, true);
  expect(fallback.parent).toBeNull();
  expect(board.roadEntityMeshes.get(1).userData.token).toBe('timer');
});

it('explains the two rewards and the current traveller’s mechanical dog risk in the tile inspector', () => {
  const state = new GameState({ seed: 64 });
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }]);
  const engine = new GameEngine(state);
  const notes = () => describeMapTile(state, engine, 1).notes.join(' ');
  state.roadEntities = [{ type: 'GIFT_BOX', tileId: 1 }];
  expect(notes()).toContain('随机补给');
  state.roadEntities[0].type = 'COUPON_CHEST';
  expect(notes()).toContain('领取商店点券');
  state.roadEntities[0].type = 'DOG';
  expect(notes()).toContain('步行经过会被截停');
  state.getCurrentPlayer().vehicle = 'MOTOR';
  expect(notes()).toContain('可以直接驶过');
});
