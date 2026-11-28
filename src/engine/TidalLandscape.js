import * as THREE from 'three';
import { paintedParts } from './PaintedParts.js';

// Stitch neighbouring cross-sections. Separate faces preserve the sharp lips of each terrace.
function terrainRibbon(sections, palette, name) {
  const positions = [], colors = [];
  const shades = palette.map(hex => new THREE.Color(hex));
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    for (let j = 0; j < shades.length; j++) {
      const shade = shades[j].clone().multiplyScalar(.98 + .04 * Math.sin(i * 1.7 + j * .8));
      for (const point of [a[j], b[j], a[j + 1], b[j], b[j + 1], a[j + 1]]) {
        positions.push(...point);
        colors.push(shade.r, shade.g, shade.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .9, side: THREE.DoubleSide
  }));
  mesh.receiveShadow = true;
  mesh.name = name;
  return mesh;
}

export function createTidalShelves(points, region) {
  const harbor = region === 'grand-bay';
  const sections = points.map(([x, z], i) => {
    const nz = z + (harbor ? 3 : 0), radius = Math.hypot(x, nz);
    const angle = Math.atan2(nz, x);
    // The island's launch ramp at the east bend opens directly onto the sea.
    const exposure = harbor ? Math.sin(Math.PI * (i / (points.length - 1)))
      : THREE.MathUtils.smoothstep(z, 4, 21);
    const swell = .5 + .5 * Math.cos(5 * angle + .4);
    const width = harbor ? (.04 + 4.6 * Math.sqrt(exposure)) : .9 + exposure * (3.2 + 1.5 * swell);
    const pocket = .21 * exposure * Math.max(0, Math.cos(15 * angle + .7));
    const shelf = harbor ? -.09 : .017;
    const steps = [
      [0, shelf], [.16, shelf - .045], [.185, -.21], [.34, -.22], [.37, -.33],
      [.43, -.36], [.46, -.44], [.46 + pocket, -.44], [.51 + pocket, -.34],
      [.83, -.43], [.93, -.54], [1, -.78]
    ];
    return steps.map(([offset, y]) => [x + width * offset * x / radius, y, z + width * offset * nz / radius]);
  });
  const colors = harbor
    ? ['#a5a76f', '#a97859', '#eac28b', '#a07c65', '#bec098', '#6d9e92', '#5ea8a1', '#92ac94', '#cfb994', '#dfd4ae', '#97b7a6']
    : ['#d4bd81', '#ae8369', '#f1d29d', '#b99072', '#c9c89e', '#82b1a9', '#53a6a8', '#94bdac', '#e1c6a0', '#f6e0b2', '#83b8b2'];
  return terrainRibbon(sections, colors, harbor ? 'sandstone-harbor-shelf' : 'reef-tide-pools');
}

function sedge(paint, x, y, z, height, color, angle) {
  for (let i = 0; i < 5; i++) {
    const yaw = angle + i * Math.PI * 2 / 5;
    const blade = new THREE.ConeGeometry(.11, height, 3).rotateZ(.32 + (i % 2) * .2).rotateY(yaw);
    paint.add(blade, color, x - .09 * Math.cos(yaw), y + height * .38, z + .09 * Math.sin(yaw));
  }
}

// A low, curved stormwater bed occupies the open grass between the first two quay plots.
export function createQuayRainGarden() {
  const garden = new THREE.Group();
  garden.name = 'quay-rain-garden';
  const center = [-51.8, 32.90];
  function point(angle, radius, height) {
    const bend = .16 * Math.cos(2 * angle - .4);
    return [center[0] + 3.46 * radius * Math.cos(angle), height,
      center[1] + radius * (1.33 * Math.sin(angle) + bend)];
  }
  const sections = Array.from({ length: 33 }, (_, i) => {
    const a = i * Math.PI / 16;
    return [[1.02, .03], [1, .23], [.94, .31], [.84, .31], [.8, .17],
      [.70, .17], [.64, .12], [.54, .12], [.51, .105], [.28, .105], [0, .105]]
      .map(([radius, y]) => point(a, radius, y));
  });
  garden.add(terrainRibbon(sections, ['#af8c66', '#e3c194', '#f4d5a4', '#a48564', '#b7a67a',
    '#c1b68c', '#c3c897', '#93b394', '#80c8bb', '#51aea9'], 'quay-rain-basin'));
  const planting = paintedParts();
  // Root the overlapping green cushions in the back half and leave the bright water visible in front.
  for (let i = 0; i < 20; i++) {
    const a = Math.PI + i / 19 * Math.PI;
    const [x, y, z] = point(a, .85, .31);
    const crown = new THREE.IcosahedronGeometry(1, 0).scale(.54, .26 + (i % 3) * .05, .3);
    planting.add(crown, ['#578469', '#76a261', '#a3b56e'][i % 3], x, y + .10, z, 0, .24 * Math.cos(a));
    if (i % 3 === 1) sedge(planting, x, y + .13, z - .11, .59, '#8f9e51', a);
  }
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    const [x, y, z] = point(a, .91, .319);
    const joint = new THREE.BoxGeometry(.048, .015, .21);
    planting.add(joint, '#b49873', x, y, z, 0, Math.atan2(Math.cos(a) / 3.46, Math.sin(a) / 1.33));
  }
  garden.add(planting.finish('quay-sedge-bank'));
  return garden;
}

// Follow the inside of the curved timber jetty. Leave a gap for the open market entrance.
export function createReefPlanting() {
  const planting = paintedParts();
  const sections = [];
  for (const [start, end] of [[-.43, -.035], [.052, .40]]) {
    const bank = [];
    for (let i = 0; i <= 26; i++) {
      const a = start + (end - start) * i / 26;
      const radial = (offset, y) => [(32 - offset) * Math.sin(a), y, (24.5 - offset) * Math.cos(a)];
      const taper = .14 + .86 * Math.sin(Math.PI * (i / 26)) ** .6;
      const middle = 1.87 + .10 * Math.sin(a * 19);
      bank.push([[-.48, .045], [-.36, .27], [-.18, .34], [.16, .36], [.35, .24], [.44, .045]]
        .map(([offset, y]) => radial(middle + offset * taper, y * taper + .03)));
      if (i % 2 === 1) {
        const [x, y, z] = radial(middle + .10 * Math.cos(i), .32 * taper);
        const stone = new THREE.IcosahedronGeometry(1, 0).scale(.49 * taper, .22 * taper, .30 * taper);
        planting.add(stone, i % 4 === 1 ? '#a3977e' : '#baab87', x, y, z, 0, a);
        if (i % 4 === 1) sedge(planting, x + .24, y, z - .12, .62 * taper, '#779457', a);
      }
    }
    sections.push(terrainRibbon(bank, ['#a18e75', '#c5ad88', '#a8b27b', '#93a36c', '#bdad86'], 'reef-bank'));
  }
  const group = new THREE.Group();
  group.name = 'reef-boardwalk-dunes';
  group.add(...sections, planting.finish('reef-stones-and-sedges'));
  return group;
}
