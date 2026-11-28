import * as THREE from 'three';
import { expect, it } from 'vitest';
import { MAP_DEFINITIONS } from '../../src/game/MapData.js';
import { MapRuntime } from '../../src/game/MapRuntime.js';
import { routeChoiceColor } from '../../src/game/QuayRoutes.js';
import { createRoadNetwork } from '../../src/engine/RoadNetwork.js';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';

function checkPaving(road, map, runtime, direction) {
  road.syncRouteMarkings(runtime, direction);
  const arcs = road.getObjectByName('road-fork-rings');
  const arrows = road.getObjectByName('road-flow-chevrons');
  let edgeCount = 0, arcIndex = 0;
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (const tile of map.tiles) {
    const options = runtime.getNextOptions(tile.id, direction);
    edgeCount += options.length;
    if (options.length < 2) continue;
    for (const [i, id] of options.entries()) {
      const destination = runtime.getTile(id);
      const exit = new THREE.Vector3(destination.position.x - tile.position.x, 0, destination.position.z - tile.position.z).normalize();
      const heading = new THREE.Vector3();
      const pieces = i === 0 ? 1 : 2;
      for (let j = 0; j < pieces; j++) {
        arcs.getMatrixAt(arcIndex, matrix);
        arcs.getColorAt(arcIndex++, color);
        expect('#' + color.getHexString()).toBe(routeChoiceColor(map.id, tile.id, id, i));
        const position = new THREE.Vector3().setFromMatrixPosition(matrix);
        expect(Math.hypot(position.x - tile.position.x, position.z - tile.position.z)).toBeLessThan(.85);
        expect(position.y).toBeGreaterThan(.2);
        expect(position.y).toBeLessThan(.3);
        heading.add(new THREE.Vector3(0, 0, 1).transformDirection(matrix));
      }
      expect(heading.normalize().dot(exit)).toBeCloseTo(1, 6);
    }
  }
  expect(arcs?.count ?? 0).toBe(arcIndex);
  expect(Boolean(arcs?.visible)).toBe(arcIndex > 0);
  const harborTips = road.children.filter(child => child.userData.forkDirection && child.visible);
  for (const tip of harborTips) {
    const { from, to } = tip.userData.forkDirection;
    const options = runtime.getNextOptions(from, direction);
    expect(options.length).toBeGreaterThan(1);
    expect('#' + tip.material.color.getHexString()).toBe(routeChoiceColor(map.id, from, to, options.indexOf(to)));
  }
  expect(arrows.count + harborTips.length).toBe(edgeCount);
}

it.each(MAP_DEFINITIONS)('marks only legal exits in both directions before and after a route lock on $id', map => {
  const road = createRoadNetwork(map);
  const runtime = new MapRuntime(map);
  for (const direction of [1, -1]) checkPaving(road, map, runtime, direction);
  for (const tile of map.tiles.filter(tile => tile.next.length > 1)) runtime.setNextOptions(tile.id, [tile.next[1]]);
  for (const direction of [-1, 1]) checkPaving(road, map, runtime, direction);
  expect(road.getObjectByName('road-fork-rings')?.visible ?? false).toBe(false);
  if (map.id === 'city-loop') expect(road.getObjectByName('road-fork-rings')).toBeUndefined();
  BoardBuilder.prototype.disposeObject(road);
});

it('separates local and express exits that share a bearing and keeps the step marks below the tiles', () => {
  const map = MAP_DEFINITIONS.find(board => board.id === 'taiwan-loop');
  const road = createRoadNetwork(map);
  const arrows = road.getObjectByName('road-flow-chevrons');
  const tile = map.tiles[25], matrix = new THREE.Matrix4();
  const first = map.tiles.slice(0, 25).reduce((n, previous) => n + previous.next.length, 0);
  const signs = [first, first + 1].map(i => {
    arrows.getMatrixAt(i, matrix);
    return {
      at: new THREE.Vector3().setFromMatrixPosition(matrix),
      heading: new THREE.Vector3(0, 0, 1).transformDirection(matrix)
    };
  });
  expect(signs[0].heading.dot(signs[1].heading)).toBeCloseTo(1);
  for (const sign of signs) {
    expect(sign.heading.x).toBeCloseTo(1);
    expect(sign.at.x).toBeGreaterThan(tile.position.x);
    expect(sign.at.y).toBeLessThan(.3);
  }
  expect(Math.abs(signs[0].at.z - signs[1].at.z)).toBeGreaterThan(.8);
  BoardBuilder.prototype.disposeObject(road);
});
