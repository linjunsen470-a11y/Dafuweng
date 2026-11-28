import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { MAP_DEFINITIONS } from '../../src/game/MapData.js';
import { createRoadNetwork } from '../../src/engine/RoadNetwork.js';
import { createDepartureLandmark } from '../../src/engine/DepartureLandmarks.js';
import { BoardBuilder } from '../../src/engine/BoardBuilder.js';

const roadWidth = map => map.roadWidth || Math.max(2.8, (map.tileSize || 4.4) * .82);
const point = tile => new THREE.Vector3(tile.position.x, 0, tile.position.z);

it.each(MAP_DEFINITIONS)('faces the outgoing street and leaves the real approach to $id clear', map => {
  const road = createRoadNetwork(map);
  road.updateMatrixWorld(true);
  const gate = road.getObjectByName('road-start-arch');
  const mesh = gate.getObjectByName('departure-' + map.id);
  expect(gate.children).toEqual([mesh]);
  const start = map.tiles.find(tile => tile.id === map.spawnTile);
  const next = map.tiles.find(tile => tile.id === start.next[0]);
  const previous = map.tiles.find(tile => tile.next.includes(start.id));
  expect(gate.getWorldDirection(new THREE.Vector3()).distanceTo(point(next).sub(point(start)).normalize())).toBeLessThan(1e-6);
  expect(gate.position.x).toBe(start.position.x);
  expect(gate.position.z).toBe(start.position.z);

  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  ray.far = 2.8;
  for (const [from, to] of [[previous, start], [start, next]]) {
    const a = point(from), b = point(to);
    const normal = b.clone().sub(a).normalize().cross(new THREE.Vector3(0, 1, 0));
    for (let i = 0; i <= 28; i++) {
      for (const offset of [-.75, 0, .75]) {
        ray.ray.origin.copy(a).lerp(b, i / 28).addScaledVector(normal, offset).y = 2.8;
        expect(ray.intersectObject(mesh, false)).toHaveLength(0);
      }
    }
  }
  const material = vi.spyOn(mesh.material, 'dispose');
  const geometry = vi.spyOn(mesh.geometry, 'dispose');
  BoardBuilder.prototype.disposeObject(gate);
  expect(material).toHaveBeenCalledOnce();
  expect(geometry).toHaveBeenCalledOnce();
});

it('makes each station recognizable by its solid silhouette from either side of the street', () => {
  const silhouettes = new Set();
  for (const map of MAP_DEFINITIONS) {
    const station = createDepartureLandmark(map.id, roadWidth(map));
    station.updateMatrixWorld(true);
    const [mesh] = station.children;
    const pos = mesh.geometry.getAttribute('position');
    expect(mesh.material.vertexColors).toBe(true);
    expect(pos.count / 3).toBeLessThan(2200);
    expect(mesh.geometry.getAttribute('color').count).toBe(pos.count);
    const extent = new THREE.Box3().setFromObject(station);
    expect(extent.max.y).toBeGreaterThan(3.4);
    expect(extent.max.y).toBeLessThan(5);
    const ray = new THREE.Raycaster();
    const silhouette = side => {
      ray.ray.direction.set(0, 0, -side);
      let result = '';
      for (let y = .125; y < 5; y += .25) {
        for (let x = -2.85; x < 2.9; x += .2) {
          ray.ray.origin.set(x, y, side * 8);
          result += ray.intersectObject(mesh, false).length ? '#' : '.';
        }
      }
      return result;
    };
    const front = silhouette(1);
    expect(front).toContain('#');
    expect(silhouette(-1)).toBe(front);
    silhouettes.add(front);
    BoardBuilder.prototype.disposeObject(station);
  }
  expect(silhouettes.size).toBe(MAP_DEFINITIONS.length);
});
