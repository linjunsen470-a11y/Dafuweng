import * as THREE from 'three';

const TEXTURE_FILES = {
  road: 'assets/board/road_boulevard.jpg',
  grass: 'assets/board/grass_meadow.jpg',
  roof: 'assets/board/roof_tiles.jpg',
  plaza: 'assets/board/plaza_stone.jpg',
  cottage: 'assets/board/facade_cottage.jpg',
  tower: 'assets/board/facade_tower.jpg'
};

const variantsByKind = new Map();
let loader = null;

function createFallbackTexture(kind) {
  const colors = {
    road: '#e8cfa5',
    grass: '#68c44d',
    roof: '#fff2d8',
    plaza: '#ecd4b0',
    cottage: '#fde3ba',
    tower: '#67c8f2'
  };
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas?.getContext) {
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = colors[kind] || '#f2e2c2';
      ctx.fillRect(0, 0, 16, 16);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.userData.sharedBoardTexture = true;
      return tex;
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array([240, 224, 194, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.userData.sharedBoardTexture = true;
  tex.needsUpdate = true;
  return tex;
}

// A material may render (or clone its repeat variant) before the JPEG has downloaded.
export function getRichmanTexture(kind, repeatX = 1, repeatY = 1) {
  let variants = variantsByKind.get(kind);
  if (!variants) {
    const base = createFallbackTexture(kind);
    base.anisotropy = 4;
    variants = new Map([['1|1', base]]);
    variantsByKind.set(kind, variants);

    const path = TEXTURE_FILES[kind];
    const isTest = Boolean(globalThis.__VITEST__ || globalThis.process?.env?.VITEST);
    if (path && base.isCanvasTexture && typeof Image !== 'undefined' && !isTest) {
      loader ??= new THREE.ImageLoader();
      loader.load((import.meta.env?.BASE_URL || '/') + path, image => {
        const source = new THREE.Source(image);
        for (const texture of variants.values()) {
          // WebGL2 cannot grow the GPU storage allocated for the small placeholder.
          texture.dispose();
          texture.source = source;
          texture.needsUpdate = true;
        }
      });
    }
  }

  const key = `${repeatX}|${repeatY}`;
  if (!variants.has(key)) {
    const variant = variants.get('1|1').clone();
    variant.repeat.set(repeatX, repeatY);
    variants.set(key, variant);
  }
  return variants.get(key);
}
