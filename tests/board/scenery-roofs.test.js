// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createTownCourts } from '../../src/engine/TownCourts.js';
import { GRAND_BAY_MAP } from '../../src/game/GrandMapData.js';

afterEach(() => vi.restoreAllMocks());

function compile(material) {
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <color_fragment>' };
  material.onBeforeCompile(shader);
  return shader;
}

it('bakes four district patterns and gives the batched town roofs the cached sample', async () => {
  vi.resetModules();
  const { finishRoofs, surfaceTexture } = await import('../../src/engine/BoardSurfaceArt.js');
  const paints = new Map();
  const contexts = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    const noop = () => {};
    const paint = {
      beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, fillRect: noop,
      quadraticCurveTo: vi.fn(), createLinearGradient: vi.fn(() => ({ addColorStop: noop }))
    };
    paints.set(this, paint);
    return paint;
  });
  const [slate, metal, pans, shakes] = ['grand-bay', 'city-loop', 'taiwan-loop', 'fortune-crossroads']
    .map(id => surfaceTexture(id, 'roof'));
  expect(surfaceTexture('island-fork', 'roof')).toBe(metal);
  expect(surfaceTexture('grand-bay', 'roof')).toBe(slate);
  expect(contexts).toHaveBeenCalledTimes(4);
  const patterns = [slate, metal, pans, shakes].map(texture => {
    expect(texture.image.width).toBe(256);
    expect(texture.wrapS).toBe(THREE.RepeatWrapping);
    const c = paints.get(texture.image);
    return [c.createLinearGradient.mock.calls[0], c.quadraticCurveTo.mock.calls.length];
  });
  expect(new Set(patterns.map(pattern => JSON.stringify(pattern))).size).toBe(4);

  // No additional roof or grass canvas is needed for the town's individual buildings.
  contexts.mockReturnValue(null);
  const court = createTownCourts(GRAND_BAY_MAP);
  const meshes = court.children.length;
  finishRoofs(court, 'grand-bay');
  expect(meshes).toBeGreaterThan(0);
  expect(court.children).toHaveLength(meshes);
  for (const mesh of court.children) {
    expect(compile(mesh.material).uniforms.roofPaper.value).toBe(slate);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

it('supplies valid textures for both shader samplers when 2D canvas is unavailable', async () => {
  vi.resetModules();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const { finishRoofs } = await import('../../src/engine/BoardSurfaceArt.js');
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  finishRoofs(mesh, 'grand-bay');
  const { roofPaper, districtPaper } = compile(mesh.material).uniforms;
  expect(roofPaper.value.isDataTexture).toBe(true);
  expect(districtPaper.value.isDataTexture).toBe(true);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
