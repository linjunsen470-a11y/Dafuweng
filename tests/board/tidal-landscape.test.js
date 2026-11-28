import { expect, it } from 'vitest';
import * as THREE from 'three';
import { GRAND_BAY_MAP, ISLAND_FORK_MAP } from '../../src/game/MapData.js';
import { traceTideIslandShore } from '../../src/game/HarborCoastline.js';
import { planClassicFrontages } from '../../src/engine/ClassicFrontages.js';
import { createHarborPromenade } from '../../src/engine/HarborPromenade.js';
import { createReefPlanting, createTidalShelves } from '../../src/engine/TidalLandscape.js';

function clearance(mesh, map) {
  const v = new THREE.Vector3(), nearest = new THREE.Vector3();
  const edges = map.tiles.flatMap(tile => tile.next.map(next => {
    const a = tile.position, b = map.tiles[next].position;
    return new THREE.Line3(new THREE.Vector3(a.x, 0, a.z), new THREE.Vector3(b.x, 0, b.z));
  }));
  const sites = map.tiles.flatMap(tile => {
    const p = tile.lot?.position ?? tile.serviceFrontage?.position;
    if (!p) return [];
    const yaw = Math.atan2(tile.position.x - p.x, tile.position.z - p.z);
    return [{ p, sin: Math.sin(yaw), cos: Math.cos(yaw), halfW: tile.large ? 2.15 : 1.60, halfD: tile.large ? 1.775 : 1.60 }];
  });
  let road = Infinity, lot = Infinity;
  mesh.traverse(part => {
    const positions = part.geometry?.getAttribute('position');
    if (!positions) return;
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i);
      v.y = 0;
      for (const edge of edges) road = Math.min(road, edge.closestPointToPoint(v, true, nearest).distanceTo(v));
      for (const { p, sin, cos, halfW, halfD } of sites) {
        const dx = v.x - p.x, dz = v.z - p.z;
        lot = Math.min(lot, Math.max(Math.abs(dx * cos - dz * sin) - halfW, Math.abs(dx * sin + dz * cos) - halfD));
      }
    }
  });
  return { road, lot };
}

it('keeps planted bands below pawn height and away from every traversable edge and oriented plot', () => {
  const garden = createHarborPromenade().getObjectByName('quay-rain-garden');
  for (const [feature, map] of [[garden, GRAND_BAY_MAP], [createReefPlanting(), planClassicFrontages(ISLAND_FORK_MAP)]]) {
    const bounds = new THREE.Box3().setFromObject(feature);
    expect(bounds.max.y).toBeLessThan(1);
    expect(bounds.getSize(new THREE.Vector3()).x).toBeGreaterThan(7);
    const { road, lot } = clearance(feature, map);
    expect(road).toBeGreaterThan(3);
    expect(lot).toBeGreaterThan(.1);
  }
});

it('builds a stepped reef with tide pools outside the shoreline and a narrow mouth at the launch ramp', () => {
  const shape = new THREE.Shape();
  traceTideIslandShore(shape);
  const outline = shape.getPoints(12).map(p => [p.x, p.y]);
  const mesh = createTidalShelves(outline, 'island-fork');
  const bounds = new THREE.Box3().setFromObject(mesh);
  expect(bounds.min.y).toBeLessThan(-.62);
  expect(bounds.max.y).toBeLessThan(.02);
  const { road, lot } = clearance(mesh, planClassicFrontages(ISLAND_FORK_MAP));
  expect(road).toBeGreaterThan(7);
  expect(lot).toBeGreaterThan(2);

  const depthAt = angle => {
    const start = new THREE.Vector3(40 * Math.cos(angle), 3, 40 * Math.sin(angle));
    const ray = new THREE.Raycaster(start, new THREE.Vector3(0, -1, 0));
    const heights = [];
    for (let r = 20; r <= 43; r += .05) {
      ray.ray.origin.set(r * Math.cos(angle), 3, r * Math.sin(angle));
      const hit = ray.intersectObject(mesh)[0];
      if (hit) heights.push(hit.point.y);
    }
    return heights;
  };
  const launch = depthAt(0), beach = depthAt(Math.PI * .41);
  expect(launch.length * .05).toBeLessThan(1.1);
  expect(beach.length * .05).toBeGreaterThan(4);
  expect(beach.filter(y => Math.abs(y + .44) < .002).length * .05).toBeGreaterThan(.15);
});
