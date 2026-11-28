import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { buildRichPropertyStructure } from '../../src/engine/PropertyBuildings.js';

// Roof labels have a screen-space size. Here we measure the solid architecture under them.
vi.mock('../../src/engine/PropertyBadges.js', () => ({ createPropertyBadgeSprite: () => new THREE.Object3D() }));

function building(type, large, level = 1) {
  const model = buildRichPropertyStructure({ level, ownerColor: '#b16345', buildingType: type, large });
  model.updateMatrixWorld(true);
  return model;
}

function firstHit(model, origin, direction) {
  const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction));
  return ray.intersectObject(model, true)[0]?.point;
}

it.each([false, true])('fits all commercial silhouettes inside the ownership plinth (large %s)', large => {
  const halfWidth = large ? 2.15 : 1.60;
  const halfDepth = large ? 1.775 : 1.60;
  for (const type of ['MALL', 'HOTEL', 'LAB']) {
    const bounds = level => new THREE.Box3().setFromObject(building(type, large, level));
    const low = bounds(1), high = bounds(5);
    expect(high.max.y).toBeGreaterThan(low.max.y + 2.5);
    for (const box of [low, high]) {
      expect(Math.max(Math.abs(box.min.x), box.max.x)).toBeLessThan(halfWidth);
      expect(Math.max(Math.abs(box.min.z), box.max.z)).toBeLessThan(halfDepth);
    }
  }
});

it('shades three wide market stalls while leaving a clear side-to-side lane under the hotel porch', () => {
  const market = building('MALL', true);
  const hotel = building('HOTEL', true);
  const above = (model, x) => firstHit(model, [x, 8, 1.38], [0, -1, 0]);
  for (const x of [-1.30, 0, 1.30]) {
    const awning = above(market, x);
    expect(awning.y).toBeGreaterThan(1.28);
    expect(awning.y).toBeLessThan(1.55);
  }
  expect(above(hotel, 1.30)).toBeUndefined();
  expect(above(hotel, 0).y).toBeGreaterThan(1.6);
  expect(firstHit(hotel, [3, .8, 1.38], [-1, 0, 0])).toBeUndefined();
  expect(firstHit(hotel, [3, .8, 1.58], [-1, 0, 0])).toBeDefined(); // lantern pillars
});

it('steps from the high observatory down to three sunshades on the glass workshop', () => {
  const lab = building('LAB', true, 3);
  expect(lab.userData.rotor.parent).toBe(lab);
  const hall = firstHit(lab, [-.60, 15, -.22], [0, -1, 0]);
  const workshop = z => firstHit(lab, [1.28, 15, z], [0, -1, 0]).y;
  expect(hall.y).toBeGreaterThan(workshop(0) + 2);
  // Looking down the side, each blade rises before the next one starts lower.
  for (const z of [-1.06, -.25, .56]) {
    expect(workshop(z + .34)).toBeGreaterThan(workshop(z) + .11);
  }
});
