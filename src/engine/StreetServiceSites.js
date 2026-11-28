import { facilityFacing, harborFacility } from './HarborFacilities.js';

// Render-only offsets in board units. The first two harbor stops use the quay side:
// the opposite pavement is already occupied by the deep shop arcades.
const curbOffsets = {
  'grand-bay': {
    2: [0, 4], 5: [-0.5, 4], 22: [0, 4], 27: [4, 0.5], 37: [-4, 0],
    49: [-1, -4.5], 52: [0, 4], 77: [4, 0], 92: [-2.5, 3]
  },
  'fortune-crossroads': {
    3: [-3.5, 2.5], 11: [-2.5, -3.5], 15: [2.5, 3.5], 19: [4, -1.5], 31: [3.5, -2.5]
  },
  'city-loop': { 4: [0, -4.5], 22: [0, -4.5] },
  'island-fork': { 4: [2.5, 3.5], 22: [-4, -1.5] },
  'taiwan-loop': { 4: [0, -4.5], 22: [0, 4.5], 36: [-4, 0.5] }
};

const serviceTypes = new Set(['CHANCE', 'COUPON', 'LOTTERY']);

export function planStreetServiceSites(map) {
  const sites = new Map();
  const offsets = curbOffsets[map?.id];
  if (!offsets) return sites;
  for (const tile of map.tiles) {
    if (!tile.position || !serviceTypes.has(tile.type)) continue;
    const harbor = harborFacility(map, tile);
    const frontage = tile.serviceFrontage;
    if (harbor) {
      sites.set(tile.id, { x: harbor.x, z: harbor.z, rotation: facilityFacing(tile, harbor) });
    } else if (frontage?.position) {
      sites.set(tile.id, { ...frontage.position, rotation: frontage.rotation });
    } else if (offsets[tile.id]) {
      const [dx, dz] = offsets[tile.id];
      sites.set(tile.id, {
        x: tile.position.x + dx, z: tile.position.z + dz, rotation: Math.atan2(-dx, -dz)
      });
    }
  }
  return sites;
}
