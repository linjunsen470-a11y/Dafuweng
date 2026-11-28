import * as THREE from 'three';

// One pattern repeat spans four board units. Mortar and bevels are part of the
// opaque material, so intersecting streets do not need a second decal surface.
const SIZE = 128;
const JOINT = 0, FACE = 1, LIGHT_EDGE = 4, INLAY = 5;
const wrap = (n, length) => ((n % length) + length) % length;

function cutBlock(u, v, width, height, face) {
  if (u < 1 || v < 1) return JOINT;
  if ((u < 2 || v < 2) && u < width - 2 && v < height - 2) return LIGHT_EDGE;
  return face;
}

function wharfBoards(x, y) {
  const row = Math.floor(y / 16);
  const staggered = x + (row % 4) * 16;
  const plank = Math.floor(staggered / 64);
  const u = wrap(staggered, 64), v = wrap(y, 16);
  const end = Math.min(u, 64 - u), side = Math.min(v, 16 - v);
  if ((end - 5) ** 2 + (side - 4) ** 2 < 1.8) return JOINT;
  const grain = v - 8 - 1.3 * Math.sin(u * .12 + row);
  if ((u - 33) ** 2 / 280 + grain ** 2 / .8 < 1) return INLAY;
  return cutBlock(u, v, 64, 16, FACE + (wrap(plank, 2) + row) % 3);
}

function cityOctagons(x, y) {
  const u = wrap(x, 32), v = wrap(y, 32);
  const diagonal = Math.min(u, 32 - u) + Math.min(v, 32 - v);
  if (diagonal < 7) return INLAY;
  if (diagonal < 8) return JOINT;
  const face = FACE + (Math.floor(x / 32) + 2 * Math.floor(y / 32)) % 3;
  return cutBlock(u, v, 32, 32, face);
}

// Staggered convex shell courses. The small rays sit inside the fan, clear of its rim.
function shellCrown(row, x) {
  return row * 16 - 6 * Math.sin(Math.PI * wrap(x + row * 16, 32) / 32);
}
function islandFans(x, y) {
  let row = Math.floor(y / 16);
  if (y >= shellCrown(row + 1, x)) row++;
  const u = wrap(x + row * 16, 32);
  const depth = y - shellCrown(row, x);
  if (depth < 1 || u < 1) return JOINT;
  if (depth < 2.2) return LIGHT_EDGE;
  if (depth > 4 && depth < 10 && Math.abs(Math.abs(u - 16) - (13 - depth * .55)) < .65) return INLAY;
  return FACE + (wrap(row, 8) + wrap(Math.floor((x + row * 16) / 32), 4)) % 3;
}

function oldTownWeave(x, y) {
  const col = Math.floor(x / 32), row = Math.floor(y / 32);
  const vertical = (col + row) % 2 === 1;
  const u = wrap(vertical ? y : x, 32), v = wrap(vertical ? x : y, 32);
  return cutBlock(u, v % 16, 32, 16, FACE + (col + row + Math.floor(v / 16)) % 3);
}

// Site offsets repeat every four cells. Neighboring flagstones therefore share
// their irregular edges both inside a texture and at the bilinear wrap seam.
const stoneSites = [
  [12, 17], [21, 11], [14, 19], [18, 10], [19, 12], [11, 19], [22, 17], [14, 21],
  [10, 14], [19, 21], [12, 10], [21, 16], [22, 20], [14, 10], [18, 15], [10, 18]
];
function valleyFlagstones(x, y) {
  const col = Math.floor(x / 32), row = Math.floor(y / 32);
  let first = Infinity, second = Infinity, firstId = 0;
  let firstX = 0, firstY = 0, secondX = 0, secondY = 0;
  for (let j = row - 1; j <= row + 1; j++) {
    for (let i = col - 1; i <= col + 1; i++) {
      const id = wrap(j, 4) * 4 + wrap(i, 4);
      const sx = i * 32 + stoneSites[id][0], sy = j * 32 + stoneSites[id][1];
      const distance = (x - sx) ** 2 + (y - sy) ** 2;
      if (distance < first) {
        second = first; secondX = firstX; secondY = firstY;
        first = distance; firstX = sx; firstY = sy; firstId = id;
      } else if (distance < second) {
        second = distance; secondX = sx; secondY = sy;
      }
    }
  }
  const edge = (second - first) / (2 * Math.hypot(firstX - secondX, firstY - secondY));
  if (edge < .8) return JOINT;
  if (edge < 2.1 && firstX + firstY > secondX + secondY) return LIGHT_EDGE;
  return FACE + firstId % 3;
}

// Darker cut stone frames the street. The sidewalk has wider slabs and quieter joints.
function blockCourses(x, y, width, height) {
  const row = Math.floor(y / height);
  const offset = x + (row % 2) * width / 2;
  const col = wrap(Math.floor(offset / width), SIZE / width);
  return cutBlock(wrap(offset, width), wrap(y, height), width, height, FACE + (row + col) % 3);
}

const streets = {
  'grand-bay': {
    sample: wharfBoards, curb: 0xab8969,
    colors: [0x967453, 0xe7c391, 0xdcb581, 0xeed0a0, 0xf6ddb4, 0xd4af7f]
  },
  'city-loop': {
    sample: cityOctagons, curb: 0x899e99,
    colors: [0xaa9d86, 0xe5d5b9, 0xecddc6, 0xe4cfb1, 0xf9ecd3, 0x82aaa1]
  },
  'island-fork': {
    sample: islandFans, curb: 0x75a9a4,
    colors: [0xb99b79, 0xf0d6aa, 0xe8bc95, 0xeed0a4, 0xffedc7, 0xd5ae85]
  },
  'taiwan-loop': {
    sample: oldTownWeave, curb: 0xbd8c6c,
    colors: [0xa27863, 0xd7987c, 0xe6b18b, 0xdca182, 0xf3c6a0, 0xc98d71]
  },
  'fortune-crossroads': {
    sample: valleyFlagstones, curb: 0x9b9d77,
    colors: [0x8f9677, 0xc9c19c, 0xd8caa7, 0xbfc29d, 0xe7ddbb, 0xa3a580]
  }
};

const cache = new Map();
function rgb(hex) {
  return [hex >> 16, hex >> 8 & 255, hex & 255];
}
function mix(a, b, fraction) {
  return a.map((value, i) => Math.round(value + (b[i] - value) * fraction));
}

export function streetPavingTexture(mapId, layer) {
  const id = Object.hasOwn(streets, mapId) ? mapId : 'grand-bay';
  const key = `street-paving-${id}-${layer}`;
  if (cache.has(key)) return cache.get(key);
  const street = streets[id];
  const stone = rgb(street.curb), cream = rgb(0xffedcf);
  let sample = street.sample, palette = street.colors.map(rgb);
  if (layer === 'curb' || layer === 'pave') {
    const curb = layer === 'curb';
    const tones = curb ? [-.25, .05, .18, .10, .44] : [.30, .62, .71, .66, .83];
    palette = tones.map(tone => tone < 0 ? mix(stone, [0, 0, 0], -tone) : mix(stone, cream, tone));
    sample = (x, y) => curb ? blockCourses(x, y, 32, 16) : blockCourses(x, y, 64, 32);
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const index = (y * SIZE + x) * 4;
      const color = palette[sample(x + .5, y + .5)];
      data.set(color, index);
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.name = key;
  texture.userData.sharedBoardTexture = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  cache.set(key, texture);
  return texture;
}
