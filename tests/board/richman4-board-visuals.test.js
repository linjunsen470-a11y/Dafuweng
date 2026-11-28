// @vitest-environment happy-dom
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { addPathFlowGuides, createStreetLinkRibbon } from '../../src/engine/BoardPathVisuals.js';
import { createRichTileMaterial } from '../../src/engine/BoardTileArt.js';
import { createOwnerBasePlatform, createPropertyBadgeSprite } from '../../src/engine/PropertyBadges.js';
import { buildRichPropertyStructure, buildRichVacantLot, decorateOriginalBuilding } from '../../src/engine/PropertyBuildings.js';
import { GRAND_BAY_MAP } from '../../src/game/GrandMapData.js';
import { CITY_LOOP_MAP } from '../../src/game/MapData.js';
import { BUILDINGS } from '../../src/game/ContentRegistry.js';
import { pickBoardTarget } from '../../src/ui/BoardTarget.js';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';

function stubCanvas2D(fillText = () => {}) {
  const noop = () => {};
  const grad = { addColorStop: vi.fn() };
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: '', textBaseline: '', font: '',
    fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    arc: noop, ellipse: noop, roundRect: noop, rect: noop, fill: noop, stroke: noop, clip: noop,
    save: noop, restore: noop, translate: noop, scale: noop, fillText, strokeText: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad
  };
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
}

describe('Richman 4 board path, tile art, and property building visuals', () => {
  it('adds forward-pointing chevrons, road edge stripes, and fork rings with +Z tip orientation', () => {
    const group = new THREE.Group();
    addPathFlowGuides(group, GRAND_BAY_MAP, 3.6);
    const stripes = group.getObjectByName('road-edge-stripes');
    const chevrons = group.getObjectByName('road-flow-chevrons');
    const rings = group.getObjectByName('road-fork-rings');

    expect(stripes?.isInstancedMesh).toBe(true);
    expect(chevrons?.isInstancedMesh).toBe(true);
    expect(rings?.isInstancedMesh).toBe(true);

    // Verify chevron tip points along +Z so Math.atan2(dx, dz) aligns it forward along travel direction.
    chevrons.geometry.computeBoundingBox();
    const pos = chevrons.geometry.attributes.position;
    let maxZ = -Infinity;
    let tipX = null;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z > maxZ) { maxZ = z; tipX = pos.getX(i); }
    }
    expect(maxZ).toBeGreaterThan(0.4);
    expect(Math.abs(tipX)).toBeLessThan(0.01);
  });

  it('creates Richman-4 tile materials for vacant, owned (numeric & hex colors), road, and special tiles', () => {
    const spy = stubCanvas2D();
    try {
      const propTile = GRAND_BAY_MAP.tiles.find(t => t.type === 'PROPERTY');
      const roadTile = GRAND_BAY_MAP.tiles.find(t => t.type === 'ROAD');
      const bankTile = GRAND_BAY_MAP.tiles.find(t => t.type === 'BANK');

      const vacantMat = createRichTileMaterial(propTile, GRAND_BAY_MAP);
      const ownedNumMat = createRichTileMaterial(propTile, GRAND_BAY_MAP, { ownerColor: 0xffa502, level: 3 });
      const ownedHexMat = createRichTileMaterial(propTile, GRAND_BAY_MAP, { ownerColor: '#ff4757', level: 5 });
      const roadMat = createRichTileMaterial(roadTile, CITY_LOOP_MAP);
      const bankMat = createRichTileMaterial(bankTile, GRAND_BAY_MAP);

      for (const mat of [vacantMat, ownedNumMat, ownedHexMat, roadMat, bankMat]) {
        expect(mat.map?.isCanvasTexture).toBe(true);
        if (!mat.map.userData?.sharedBoardTexture) mat.map.dispose();
        mat.dispose();
      }
      // Verify special tile textures are cached & shared across identical tile types.
      const bankMat2 = createRichTileMaterial(bankTile, GRAND_BAY_MAP);
      expect(bankMat2.map).toBe(bankMat.map);
      bankMat2.dispose();
    } finally {
      spy.mockRestore();
    }
  });

  it('escalates procedural residential heights from Lv.1 to Lv.6 and supports all commercial types', () => {
    const spy = stubCanvas2D();
    try {
      const heights = [1, 2, 3, 4, 5, 6].map(level => {
        const mesh = buildRichPropertyStructure({ level, ownerColor: '#ff5e7e', buildingType: 'RESIDENTIAL', large: false });
        const box = new THREE.Box3().setFromObject(mesh);
        return box.max.y;
      });
      for (let i = 1; i < heights.length; i++) {
        expect(heights[i]).toBeGreaterThan(heights[i - 1]);
      }

      for (const type of ['MALL', 'HOTEL', 'PARK', 'GAS_STATION', 'LAB', 'CHAIN_STORE']) {
        const comm = buildRichPropertyStructure({ level: 3, ownerColor: 0x38bdf8, buildingType: type, large: type !== 'CHAIN_STORE' });
        let hasBadge = false;
        comm.traverse(node => { if (node.userData?.isPropertyBadge) hasBadge = true; });
        expect(hasBadge).toBe(true);
      }

      const vacant = buildRichVacantLot(GRAND_BAY_MAP.tiles[1], '#18a0ae');
      let vacantMeshes = 0;
      vacant.traverse(node => { if (node.isMesh) vacantMeshes++; });
      expect(vacantMeshes).toBeLessThanOrEqual(6);

      const platform = createOwnerBasePlatform('#ff5e7e', false);
      let platformMeshes = 0;
      platform.traverse(node => { if (node.isMesh) platformMeshes++; });
      expect(platformMeshes).toBe(4);
      const plinth = platform.children.find(c => c.userData?.isOwnerLight);
      expect(plinth.material.color.getHexString()).not.toBe('0a1a28');

      const ribbon = createStreetLinkRibbon(new THREE.Vector3(0, 0, 0), new THREE.Vector3(6, 0, 0), '#ff5e7e');
      expect(ribbon.children).toHaveLength(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('tints cloned GLB roof materials toward owner color and adds a floating star badge', () => {
    const spy = stubCanvas2D();
    try {
      const group = new THREE.Group();
      const model = new THREE.Group();
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshStandardMaterial({ name: 'coral', color: '#cccccc' })
      );
      roof.position.y = 1;
      model.add(roof);
      group.add(model);

      const beforeColor = roof.material.color.getHex();
      decorateOriginalBuilding(group, model, { level: 3, ownerColor: '#ff2244', buildingType: 'RESIDENTIAL', large: false });
      expect(roof.material.color.getHex()).not.toBe(beforeColor);
      expect(model.scale.y).toBeGreaterThan(1.3);

      let badge = null;
      group.traverse(node => { if (node.userData?.isPropertyBadge) badge = node; });
      expect(badge).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  it('fits a single night-window mesh to all four sides of the recessed villa floor', () => {
    const spy = stubCanvas2D();
    try {
      const villa = buildRichPropertyStructure({ level: 2, ownerColor: '#f08064' });
      const windows = villa.children.filter(mesh => mesh.userData.isWindow);
      expect(windows).toHaveLength(1);
      villa.updateMatrixWorld(true);
      const walls = villa.children.filter(mesh => mesh.geometry?.type === 'BoxGeometry');
      for (const sign of [-1, 1]) {
        for (const [normal, origin] of [
          [[sign, 0, 0], [sign * 3, 2.20, -0.08 + 2.02 * 0.28]],
          [[0, 0, sign], [2.12 * 0.28, 2.20, sign * 3]]
        ]) {
          const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...normal).negate());
          const [pane] = ray.intersectObject(windows[0]);
          const [wall] = ray.intersectObjects(walls);
          expect(wall.distance - pane.distance).toBeCloseTo(0.03, 4);
        }
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('uses the current light for first construction, upgrades and asynchronous model refreshes', () => {
    const spy = stubCanvas2D();
    const board = Object.assign(Object.create(BoardBuilder.prototype), {
      scene3D: { scene: new THREE.Scene(), timeOfDay: 'DAY' },
      tilePositions: [new THREE.Vector3()], vacantLotMeshes: new Map(), buildingMeshes: new Map(), tileMeshes: []
    });
    const build = (level, refresh = false) => board.updateBuildingMesh(0, level, '#ff8657', 'RESIDENTIAL', refresh);
    const expectLight = (windowIntensity, ownerIntensity) => {
      const group = board.buildingMeshes.get(0);
      // Traverse nested structures: both the property and its base are children of the lot.
      const parts = [];
      group.traverse(mesh => parts.push(mesh));
      expect(parts.find(mesh => mesh.userData.isWindow).material.emissiveIntensity).toBe(windowIntensity);
      expect(parts.find(mesh => mesh.userData.isOwnerLight).material.emissiveIntensity).toBe(ownerIntensity);
    };
    document.documentElement.classList.add('reduce-motion');
    try {
      build(1);
      expectLight(0.35, 0.16);
      board.scene3D.timeOfDay = 'SUNSET';
      board.setNightMode(true);
      expectLight(1.6, 0.85);
      build(2);
      expectLight(1.6, 0.85);
      board.clearDynamicMap();
      board.tilePositions = [new THREE.Vector3()];
      board.scene3D.timeOfDay = 'NIGHT';
      build(5);
      expectLight(1.6, 0.85);
      const old = board.buildingMeshes.get(0);
      build(5, true);
      expect(board.buildingMeshes.get(0)).not.toBe(old);
      expectLight(1.6, 0.85);
      board.scene3D.timeOfDay = 'DAY';
      board.setNightMode(false);
      expectLight(0.35, 0.16);
      build(6);
      expectLight(0.35, 0.16);
    } finally {
      board.clearDynamicMap();
      spy.mockRestore();
      document.documentElement.classList.remove('reduce-motion');
    }
  });

  it('selects the broad observatory silhouette at eight azimuths where the previous narrow mast is clear', () => {
    const spy = stubCanvas2D();
    try {
      const makeBoard = level => {
        const house = buildRichPropertyStructure({ level, ownerColor: '#ff8155' });
        house.rotation.y = 0.36;
        house.updateMatrixWorld(true);
        return { buildingMeshes: new Map([[14, house]]) };
      };
      const mast = makeBoard(5);
      const observatory = makeBoard(6);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const target = new THREE.Vector3(0.65 * Math.cos(a), 9.25, 0.65 * Math.sin(a));
        const camera = new THREE.PerspectiveCamera();
        camera.position.copy(target).add(new THREE.Vector3(-8 * Math.sin(a), 0, 8 * Math.cos(a)));
        camera.lookAt(target);
        camera.updateMatrixWorld();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(), camera);
        expect(pickBoardTarget(ray, mast, null, { players: [] })).toBeNull();
        expect(pickBoardTarget(ray, observatory, null, { players: [] })?.id).toBe(14);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('labels commercial roofs with the catalogue name and the facility’s own level cap', () => {
    const draw = vi.fn();
    const spy = stubCanvas2D(draw);
    try {
      for (const { id, name, maxLevel } of BUILDINGS) {
        createPropertyBadgeSprite('#46665b', maxLevel, id, 3);
        expect(draw.mock.lastCall[0]).toBe(`${name} ${maxLevel}/${maxLevel}`);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('opens the gate onto the street and builds three different rooflines on the same official lot', () => {
    const spy = stubCanvas2D();
    const tile = GRAND_BAY_MAP.tiles.find(entry => entry.type === 'PROPERTY' && entry.lot?.position);
    const map = { ...GRAND_BAY_MAP, tiles: [tile] };
    const board = Object.assign(Object.create(BoardBuilder.prototype), {
      scene3D: { scene: new THREE.Scene(), timeOfDay: 'DAY' }, activeMapDefinition: map,
      tilePositions: [], tileMeshes: [], buildingMeshes: new Map(), specialTileMeshes: new Map(), vacantLotMeshes: new Map()
    });
    board.tilePositions[tile.id] = new THREE.Vector3(tile.position.x, 0.28, tile.position.z);
    document.documentElement.classList.add('reduce-motion');
    try {
      board.rebuildMapLandmarks(map);
      const vacant = board.vacantLotMeshes.get(tile.id);
      const gate = vacant.getObjectByName('garden-gate-and-footpath');
      vacant.updateMatrixWorld();
      const towardsRoad = board.tilePositions[tile.id].clone().sub(vacant.position).setY(0).normalize();
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(vacant.quaternion);
      expect(direction.dot(towardsRoad)).toBeCloseTo(1);
      const ray = new THREE.Raycaster(new THREE.Vector3(), direction.clone().negate(), 0, 1.3);
      ray.ray.origin.copy(vacant.localToWorld(new THREE.Vector3(0, 0.48, 2.1)));
      expect(ray.intersectObject(gate)).toHaveLength(0);
      ray.ray.origin.copy(vacant.localToWorld(new THREE.Vector3(0.56, 0.48, 2.1)));
      expect(ray.intersectObject(gate).length).toBeGreaterThan(0);
      for (const [level, name] of ['garden-gate-and-footpath', 'ridge-cottage', 'balcony-villa', 'arcade-belvedere'].entries()) {
        board.updateBuildingMesh(tile.id, level, '#d06247', 'RESIDENTIAL');
        const house = board.buildingMeshes.get(tile.id), trim = house.getObjectByName(name);
        expect(vacant.visible).toBe(false);
        expect(house.rotation.y).toBeCloseTo(vacant.rotation.y);
        trim.geometry.computeBoundingBox();
        const bounds = trim.geometry.boundingBox;
        expect(Math.max(-bounds.min.x, bounds.max.x, -bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(1.60);
        const draws = [];
        house.traverse(mesh => { if (mesh.isMesh) draws.push(mesh); });
        expect(draws.length).toBeLessThanOrEqual(8);
      }
    } finally {
      board.clearDynamicMap();
      document.documentElement.classList.remove('reduce-motion');
      spy.mockRestore();
    }
  });
});
