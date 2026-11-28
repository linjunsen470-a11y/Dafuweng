import { COLOR_GROUPS, TileType, isPropertyTile } from '../game/BoardData.js';
import { quayRoutes } from '../game/QuayRoutes.js';
import { paintMapTerrain } from './MapTerrainArt.js';

export const ATLAS_WIDTH = 260;
export const ATLAS_HEIGHT = 170;

// Keep the actual shape of the route, including square city blocks. The same
// transform places landmarks, live pieces and clicks in every view of the map.
export function atlasProjection(map) {
  const positions = map.tiles.map(tile => tile.position).filter(Boolean);
  // Include the open-water dock, off-road gardens and the tea market canal.
  const sceneryBounds = {
    'island-fork': { minX: -43, maxX: 44, minZ: -32, maxZ: 30 },
    'fortune-crossroads': { minX: -32, maxX: 32, minZ: -26, maxZ: 29 },
    'taiwan-loop': { minX: -30, maxX: 31, minZ: -24, maxZ: 30 }
  };
  const bounds = map.bounds || sceneryBounds[map.id] || {
    minX: Math.min(-20, ...positions.map(p => p.x)), maxX: Math.max(20, ...positions.map(p => p.x)),
    minZ: Math.min(-20, ...positions.map(p => p.z)), maxZ: Math.max(20, ...positions.map(p => p.z))
  };
  const scale = Math.min((ATLAS_WIDTH - 16) / Math.max(1, bounds.maxX - bounds.minX),
    (ATLAS_HEIGHT - 16) / Math.max(1, bounds.maxZ - bounds.minZ));
  const left = (ATLAS_WIDTH - (bounds.maxX + bounds.minX) * scale) / 2;
  const top = (ATLAS_HEIGHT - (bounds.maxZ + bounds.minZ) * scale) / 2;
  return {
    project: ({ x, z }) => ({ x: left + x * scale, y: top + z * scale }),
    unproject: (x, y) => ({ x: (x - left) / scale, z: (y - top) / scale })
  };
}

function stationMark(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#715841';
  ctx.lineWidth = .85;
  ctx.stroke();
}

function departureFlag(ctx, { x, y }) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 10);
  ctx.strokeStyle = '#533f32';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + .6, y - 10);
  ctx.lineTo(x + 7.2, y - 8.2);
  ctx.lineTo(x + .6, y - 5.5);
  ctx.closePath();
  ctx.fillStyle = '#cb513b';
  ctx.fill();
}

// Paint only fixed geography here. Ownership, route decisions and player pieces
// go on top of this print in the HUD. The lobby displays the print as-is.
export function paintMapAtlas(canvas, map, projection = atlasProjection(map)) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { project } = projection;
  const tiles = new Map(map.tiles.filter(tile => tile.position).map(tile => [tile.id, tile]));
  ctx.save();
  ctx.scale(canvas.width / ATLAS_WIDTH, canvas.height / ATLAS_HEIGHT);
  paintMapTerrain(ctx, map, project);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const tile of tiles.values()) {
    const a = project(tile.position);
    for (const id of tile.next || []) {
      const next = tiles.get(id);
      if (!next) continue;
      const b = project(next.position);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  const dense = tiles.size > 80;
  ctx.strokeStyle = '#655541';
  ctx.lineWidth = dense ? 3.6 : 5.5;
  ctx.stroke();
  ctx.strokeStyle = '#fff0c6';
  ctx.lineWidth = dense ? 1.9 : 3;
  ctx.stroke();

  if (map.id === 'grand-bay') {
    for (const { ids, color } of Object.values(quayRoutes)) {
      ctx.beginPath();
      ids.forEach((id, i) => {
        const p = project(tiles.get(id).position);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  for (const tile of tiles.values()) {
    const { x, y } = project(tile.position);
    if (tile.next?.length > 1) {
      const r = dense ? 2.6 : 3.6;
      ctx.fillStyle = '#fff2ce';
      ctx.strokeStyle = '#885537';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (isPropertyTile(tile)) {
      const half = dense ? .9 : 1.4;
      ctx.fillStyle = COLOR_GROUPS[tile.group]?.color || '#8a7660';
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
    } else if (tile.type !== TileType.ROAD && tile.type !== TileType.START) {
      stationMark(ctx, x, y, dense ? 1.7 : 2.4, '#edb260');
    }
  }
  const start = tiles.get(map.spawnTile) || map.tiles.find(tile => tile.type === TileType.START);
  if (start?.position) departureFlag(ctx, project(start.position));
  ctx.restore();
}

// On a short fork two legal exits may project onto almost the same pixel.
// Keep a leader on each exact tile, with its numbered button clear of the pawn.
export function atlasExitPins(origin, exits) {
  const pins = [];
  for (const target of exits) {
    const bearing = Math.atan2(target.y - origin.y, target.x - origin.x);
    const distance = Math.max(20, Math.hypot(target.x - origin.x, target.y - origin.y));
    const candidates = [0, -.85, .85, -1.55, 1.55, Math.PI].map(turn => ({
      x: Math.max(7, Math.min(ATLAS_WIDTH - 7, origin.x + distance * Math.cos(bearing + turn))),
      y: Math.max(7, Math.min(ATLAS_HEIGHT - 7, origin.y + distance * Math.sin(bearing + turn)))
    }));
    const center = candidates.find(p => Math.hypot(p.x - origin.x, p.y - origin.y) >= 17
      && pins.every(pin => Math.hypot(p.x - pin.center.x, p.y - pin.center.y) >= 14));
    pins.push({ center: center || candidates[0], target });
  }
  return pins;
}
