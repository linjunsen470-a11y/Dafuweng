import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';
import { HarborStreets } from '../../src/engine/HarborStreets.js';
import { createStreetServiceLandmark } from '../../src/engine/StreetServiceLandmarks.js';
import { GRAND_BAY_MAP } from '../../src/game/GrandMapData.js';
import { pickBoardTarget } from '../../src/ui/BoardTarget.js';

const cases = [
  [2, 'folded-gazette-canopy', 'board_news'],
  [5, 'coupon-ribbon-press', null],
  [9, 'lantern-lottery-drum', 'harbor_lottery'],
  [65, 'folded-gazette-canopy', 'civic_notice']
];

it('keeps opening landmarks present, pickable and in place across the original GLB refresh', async () => {
  const tiles = cases.map(([id]) => GRAND_BAY_MAP.tiles[id]);
  const map = { ...GRAND_BAY_MAP, tiles };
  const board = Object.assign(Object.create(BoardBuilder.prototype), {
    scene3D: { scene: new THREE.Scene() }, activeMapDefinition: map,
    tilePositions: [], specialTileMeshes: new Map(), vacantLotMeshes: new Map()
  });
  for (const tile of tiles) board.tilePositions[tile.id] = new THREE.Vector3(tile.position.x, .28, tile.position.z);
  board.rebuildMapLandmarks(map);
  const sites = new Map(), disposed = [];
  for (const [id, name] of cases) {
    const fallback = board.specialTileMeshes.get(id), marker = fallback.getObjectByName(name);
    expect(fallback.children).toEqual([marker]);
    expect(marker.material.vertexColors).toBe(true);
    sites.set(id, fallback.position.clone());
    disposed.push(vi.spyOn(marker.geometry, 'dispose'), vi.spyOn(marker.material, 'dispose'));
  }

  const art = new HarborStreets();
  art.prefabs = new THREE.Group();
  for (const file of ['city-landmarks', 'harbor-facilities', 'civic-street']) {
    const bytes = await readFile(new URL(`../../public/assets/models/${file}.glb`, import.meta.url));
    const pack = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    art.prefabs.add(...pack.scene.children.slice());
  }
  board.harborArt = art;
  board.rebuildMapLandmarks(map);
  for (const release of disposed) expect(release).toHaveBeenCalledTimes(1);
  expect(board.scene3D.scene.children).toHaveLength(4);
  for (const [id, name, source] of cases) {
    const station = board.specialTileMeshes.get(id);
    expect(station.position).toEqual(sites.get(id));
    expect(station.userData.isStaticFacility).toBe(true);
    expect(station.getObjectByName(name).isMesh).toBe(true);
    if (source) {
      expect(station.userData.originalModel).toBe(source);
      const prefab = station.children[0].children[0];
      expect(prefab).not.toBe(art.prefabs.getObjectByName(source));
      expect(prefab.scale).toEqual(art.prefabs.getObjectByName(source).scale);
    }
    station.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(station);
    const target = bounds.getCenter(new THREE.Vector3());
    for (const angle of [0, Math.PI / 2, Math.PI]) {
      const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const origin = target.clone().addScaledVector(direction, 6);
      const ray = new THREE.Raycaster(origin, direction.negate(), 0, 8.4);
      const visibleHits = [0.18, 0.32, 0.50, 0.70, 0.82].map(height => {
        ray.ray.origin.y = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, height);
        return pickBoardTarget(ray, board, null, { players: [] })?.id;
      }).filter(hit => hit != null);
      expect(visibleHits.length).toBeGreaterThanOrEqual(2);
      expect(new Set(visibleHits)).toEqual(new Set([id]));
    }
    board.disposeObject(station);
  }
});

it('keeps the lottery cage visibly open and readable from all four sides', () => {
  const booth = createStreetServiceLandmark({ id: 9, type: 'LOTTERY' });
  const marker = booth.getObjectByName('lantern-lottery-drum');
  for (let i = 0; i < 4; i++) {
    const heading = i * Math.PI / 2;
    const face = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const right = new THREE.Vector3(face.z, 0, -face.x);
    let gaps = 0, hits = 0;
    for (let x = -0.60; x <= 0.60; x += 0.10) {
      for (let y = -0.60; y <= 0.60; y += 0.10) {
        if (x*x + y*y > 0.60*0.60) continue;
        const origin = face.clone().multiplyScalar(5).addScaledVector(right, x);
        origin.y = 3.27 + y;
        const ray = new THREE.Raycaster(origin, face.clone().negate());
        if (ray.intersectObject(marker).length) hits++;
        else gaps++;
      }
    }
    expect(hits).toBeGreaterThan(20);
    expect(gaps).toBeGreaterThan(5);
  }
  marker.geometry.dispose();
  marker.material.dispose();
});
