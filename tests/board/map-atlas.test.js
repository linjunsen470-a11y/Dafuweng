import { describe, expect, it, vi } from 'vitest';
import { MapRuntime } from '../../src/game/MapRuntime.js';
import { MAP_DEFINITIONS } from '../../src/game/MapData.js';
import { ATLAS_HEIGHT, ATLAS_WIDTH, atlasExitPins, atlasProjection, paintMapAtlas } from '../../src/ui/MapAtlas.js';
import { MinimapUI } from '../../src/ui/MinimapUI.js';
import { ISLAND_OUTLINE, traceTideIslandShore } from '../../src/game/HarborCoastline.js';

describe('the map print used by the lobby and HUD', () => {
  it.each(MAP_DEFINITIONS)('keeps the shape of $id and pans to the pictured tile at phone scale', map => {
    const projection = atlasProjection(map);
    const origin = projection.project({ x: 0, z: 0 });
    const diagonal = projection.project({ x: 1, z: 1 });
    expect(diagonal.x - origin.x).toBeCloseTo(diagonal.y - origin.y);
    const rect = { left: 17, top: 28, width: 117, height: 74 };
    const hud = Object.assign(Object.create(MinimapUI.prototype), {
      projection, mapDefinition: map,
      canvas: { getBoundingClientRect: () => rect },
      scene3D: { panToMapPoint: vi.fn() }
    });
    for (const { position } of map.tiles) {
      const p = projection.project(position);
      expect(p.x).toBeGreaterThanOrEqual(7.99);
      expect(p.y).toBeGreaterThanOrEqual(7.99);
      expect(p.x).toBeLessThanOrEqual(ATLAS_WIDTH - 7.99);
      expect(p.y).toBeLessThanOrEqual(ATLAS_HEIGHT - 7.99);
      hud.handlePointer({
        clientX: rect.left + p.x / ATLAS_WIDTH * rect.width,
        clientY: rect.top + p.y / ATLAS_HEIGHT * rect.height
      });
      const [x, z] = hud.scene3D.panToMapPoint.mock.lastCall;
      expect(x).toBeCloseTo(position.x);
      expect(z).toBeCloseTo(position.z);
    }
  });

  it.each(MAP_DEFINITIONS)('prints every legal edge of $id on the terrain', map => {
    const calls = [];
    let path = [], depth = 0;
    const noop = () => {};
    const ctx = {
      arc: noop, bezierCurveTo: noop, quadraticCurveTo: noop, fill: noop, closePath: noop,
      translate: noop, rotate: noop, scale: noop, ellipse: noop, fillRect: noop,
      save() { depth++; }, restore() { depth--; expect(depth).toBeGreaterThanOrEqual(0); },
      beginPath() { path = []; },
      moveTo(x, y) { path.push(['start', x, y]); }, lineTo(x, y) { path.push(['end', x, y]); },
      stroke() { if (this.strokeStyle === '#655541') calls.push(...path); }
    };
    const projection = atlasProjection(map);
    paintMapAtlas({ width: ATLAS_WIDTH, height: ATLAS_HEIGHT, getContext: () => ctx }, map, projection);
    const expected = map.tiles.flatMap(tile => tile.next.flatMap(id => {
      const a = projection.project(tile.position);
      const b = projection.project(map.tiles.find(t => t.id === id).position);
      return [['start', a.x, a.y], ['end', b.x, b.y]];
    }));
    expect(calls).toEqual(expected);
    expect(depth).toBe(0);
  });

  it('keeps the exits of every real fork legible, including collinear exits', () => {
    for (const map of MAP_DEFINITIONS) {
      const { project } = atlasProjection(map);
      for (const tile of map.tiles.filter(t => t.next.length > 1)) {
        const origin = project(tile.position);
        const exits = tile.next.map(id => project(map.tiles.find(t => t.id === id).position));
        const pins = atlasExitPins(origin, exits);
        expect(pins.map(pin => pin.target)).toEqual(exits);
        pins.forEach(({ center }, i) => {
          expect(Math.hypot(center.x - origin.x, center.y - origin.y)).toBeGreaterThan(16);
          for (const { center: other } of pins.slice(0, i)) {
            expect(Math.hypot(center.x - other.x, center.y - other.y)).toBeGreaterThan(13);
          }
        });
      }
    }
  });

  it('overprints the blocked fork arm in the HUD and clears the mark when the route reopens', () => {
    const map = MAP_DEFINITIONS.find(m => m.id === 'island-fork');
    const runtime = new MapRuntime(map);
    const projection = atlasProjection(map);
    const hud = Object.assign(Object.create(MinimapUI.prototype), {
      projection, gameState: { mapRuntime: runtime }, tilesById: runtime.tiles
    });
    const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillRect: vi.fn() };
    runtime.setNextOptions(7, [10]);
    hud.drawClosedRoutes(ctx);
    const a = projection.project(runtime.getTile(7).position);
    const b = projection.project(runtime.getTile(8).position);
    expect(ctx.translate.mock.calls).toEqual([[a.x + (b.x - a.x) * .62, a.y + (b.y - a.y) * .62]]);
    runtime.setNextOptions(7);
    ctx.fillRect.mockClear();
    hud.drawClosedRoutes(ctx);
    expect(ctx.fillRect).not.toHaveBeenCalled();
  });

  it('keeps both island shorelines and the offshore reef dock inside the print', () => {
    const harbor = atlasProjection(MAP_DEFINITIONS.find(map => map.id === 'grand-bay'));
    const reef = atlasProjection(MAP_DEFINITIONS.find(map => map.id === 'island-fork'));
    const inside = ({ x, y }) => x >= 1 && x < ATLAS_WIDTH - 1 && y >= 1 && y < ATLAS_HEIGHT - 1;
    expect(ISLAND_OUTLINE.every(([x, z]) => inside(harbor.project({ x, z })))).toBe(true);
    const points = [];
    traceTideIslandShore({
      moveTo: (x, z) => points.push({ x, z }),
      bezierCurveTo: (_ax, _az, _bx, _bz, x, z) => points.push({ x, z })
    });
    expect(points.at(-1)).toEqual(points[0]);
    expect([...points, { x: 42.4, z: -2.5 }].every(p => inside(reef.project(p)))).toBe(true);
  });
});
