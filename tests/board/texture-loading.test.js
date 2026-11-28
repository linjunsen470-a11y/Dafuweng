// @vitest-environment happy-dom
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { getRichmanTexture } from '../../src/engine/RichmanTextures.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('renders a placeholder on the first frame and keeps repeat variants intact across the JPEG upload', () => {
  vi.stubEnv('VITEST', '');
  vi.stubGlobal('__VITEST__', false);
  const context = { fillRect: vi.fn(), fillStyle: '' };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const load = vi.spyOn(THREE.ImageLoader.prototype, 'load').mockImplementation(() => {});

  const tiled = getRichmanTexture('grass', 18, 18);
  const base = getRichmanTexture('grass');
  expect(load).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0][0]).toMatch(/grass_meadow\.jpg$/);
  expect(context.fillStyle).toBe('#68c44d');
  expect(base.image).toBeInstanceOf(HTMLCanvasElement);
  expect(tiled.source).toBe(base.source);
  const placeholder = tiled.source;
  const dispose = vi.fn();
  tiled.addEventListener('dispose', dispose);
  base.addEventListener('dispose', dispose);

  const loaded = new Image(512, 512);
  load.mock.calls[0][1](loaded);
  expect(dispose).toHaveBeenCalledTimes(2);
  expect(base.image).toBe(loaded);
  expect(tiled.source).not.toBe(placeholder);
  expect(tiled.source).toBe(base.source);
  expect(tiled.repeat.toArray()).toEqual([18, 18]);
  expect(tiled.wrapS).toBe(THREE.RepeatWrapping);
  expect(getRichmanTexture('grass', 18, 18)).toBe(tiled);
  expect(getRichmanTexture('grass', 2, 1).source).toBe(base.source);
  expect(load).toHaveBeenCalledTimes(1);
});
