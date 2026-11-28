import { Line3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MAP_DEFINITIONS } from '../../src/game/MapData.js';
import { planClassicFrontages } from '../../src/engine/ClassicFrontages.js';
import { harborFacility } from '../../src/engine/HarborFacilities.js';
import { planStreetServiceSites } from '../../src/engine/StreetServiceSites.js';

const point = ({ x, z }) => new Vector3(x, 0, z);

function radius(map, tile) {
  const harbor = harborFacility(map, tile);
  if (harbor) return Math.hypot(harbor.width, harbor.depth) / 2;
  return tile.type === 'LOTTERY' ? 1.92 : Math.hypot(1.5, 1.2) / 2;
}

it.each(MAP_DEFINITIONS)('faces every event station toward its tile on $id and keeps its footprint clear', original => {
  const map = planClassicFrontages(original);
  const before = JSON.stringify(map);
  const sites = planStreetServiceSites(map);
  const targets = map.tiles.filter(tile => ['CHANCE', 'COUPON', 'LOTTERY'].includes(tile.type));
  expect([...sites.keys()]).toEqual(targets.map(tile => tile.id));

  const halfShoulder = (map.roadWidth || Math.max(2.8, (map.tileSize || 4.4) * 0.82)) / 2 + 0.48;
  const edges = map.tiles.flatMap(tile => tile.next.map(id => new Line3(point(tile.position), point(map.tiles[id].position))));
  for (const tile of targets) {
    const site = sites.get(tile.id), center = point(site), extent = radius(map, tile);
    const entry = point(tile.position).sub(center).normalize();
    expect(new Vector3(Math.sin(site.rotation), 0, Math.cos(site.rotation)).dot(entry)).toBeCloseTo(1);
    for (const edge of edges) {
      const distance = center.distanceTo(edge.closestPointToPoint(center, true, new Vector3()));
      // Road slabs also protrude 0.21 beyond either end of the centre line.
      expect(distance).toBeGreaterThan(halfShoulder + 0.21 + extent);
    }
    for (const other of map.tiles) {
      if (other.id === tile.id) continue;
      if (other.lot) {
        const plotRadius = other.large ? Math.hypot(2.15, 1.8) : Math.hypot(1.6, 1.6);
        expect(center.distanceTo(point(other.lot.position))).toBeGreaterThan(plotRadius + extent);
      }
      const facility = harborFacility(map, other);
      const anchor = facility || other.serviceFrontage?.position || sites.get(other.id);
      if (anchor) {
        const neighborRadius = other.serviceFrontage && !facility ? 2 : radius(map, other);
        expect(center.distanceTo(point(anchor))).toBeGreaterThan(neighborRadius + extent);
      }
    }
  }
  expect(JSON.stringify(map)).toBe(before);
});

it('keeps the authored harbor facilities and existing frontage placement', () => {
  const harbor = MAP_DEFINITIONS.find(map => map.id === 'grand-bay');
  const sites = planStreetServiceSites(harbor);
  for (const id of [9, 65]) {
    const { x, z } = harborFacility(harbor, harbor.tiles[id]);
    expect(sites.get(id)).toMatchObject({ x, z });
  }
  const tile = { id: 4, type: 'CHANCE', position: { x: 5, z: 0 }, serviceFrontage: { position: { x: 0, z: 0 }, rotation: Math.PI / 2 } };
  expect(planStreetServiceSites({ id: 'city-loop', tiles: [tile] }).get(4)).toEqual({ x: 0, z: 0, rotation: Math.PI / 2 });
  expect(planStreetServiceSites({ id: 'grand-bay', tiles: [{ id: 2, type: 'CHANCE' }] }).size).toBe(0);
  expect(planStreetServiceSites({ id: 'other', tiles: [tile] }).size).toBe(0);
});
