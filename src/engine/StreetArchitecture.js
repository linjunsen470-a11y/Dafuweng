import * as THREE from 'three';
import { paintedParts } from './PaintedParts.js';
import { addFacadeWindows } from './ResidentialDetails.js';

const cream = '#ffe4b3', timber = '#80503b', coral = '#c96846', teal = '#3e827a';

// +Z faces the road. Keep the gate open in both the sale plot and the owner's first yard.
export function createPlotFrontage(width, depth, accent, variant) {
  const p = paintedParts();
  const side = width / 2 - 0.15, back = depth / 2 - 0.15;
  const tint = new THREE.Color(accent ?? coral).lerp(new THREE.Color(coral), 0.35);
  for (const sign of [-1, 1]) {
    const edge = sign * side;
    p.box(cream, edge, 0.27, 0, 0.16, 0.27, back * 2);
    p.box(tint, edge, 0.43, 0, 0.22, 0.09, back * 2);
    const gateWidth = side - 0.48;
    p.box(cream, sign * (0.48 + gateWidth / 2), 0.26, back, gateWidth, 0.24, 0.20);
    p.box(tint, sign * 0.56, 0.39, back, 0.24, 0.49, 0.24);
    p.box(cream, sign * 0.56, 0.67, back, 0.32, 0.10, 0.32);
  }
  p.box(cream, 0, 0.25, -back, side * 2, 0.24, 0.16);
  for (let i = 0; i < 3; i++) p.box(i % 2 ? '#ecc099' : '#ffdaa3', 0.06 * (i % 2), 0.17, back - i * 0.38, 0.78, 0.07, 0.26);
  const x = (variant % 2 ? -1 : 1) * (side - 0.42);
  p.box('#ad694c', x, 0.29, -back * 0.62, 0.63, 0.33, 0.83);
  for (const z of [-0.21, 0.18]) {
    p.add(new THREE.DodecahedronGeometry(0.35, 0).scale(0.86, 1.10, 1), '#6f9f61', x, 0.65, -back * 0.62 + z);
    p.add(new THREE.IcosahedronGeometry(0.13), '#ffb35e', x + 0.08, 0.88, -back * 0.62 + z);
  }
  return p.finish('garden-gate-and-footpath');
}

// Solid sloping tiles, a cream gable wall and a raised ridge keep both gable ends readable.
function gable(parts, color, x, y, z, width, depth, rise, ridgeX = 0, turn = 0) {
  const half = width / 2;
  const tileEdge = new THREE.Color(color).lerp(new THREE.Color(cream), 0.25);
  parts.profile([[-half + 0.10, 0], [ridgeX, rise - 0.06], [half - 0.10, 0]], cream, depth - 0.22, x, y, z, turn);
  for (const eave of [-half, half]) {
    const dx = eave - ridgeX;
    const localX = (eave + ridgeX) / 2;
    const pitch = Math.atan(-rise / dx);
    parts.box(color, x + localX * Math.cos(turn), y + rise / 2, z - localX * Math.sin(turn),
      Math.hypot(dx, rise) + 0.08, 0.15, depth, pitch, turn);
    for (const row of [0.42, 0.78]) {
      const offset = ridgeX + dx * row;
      parts.box(tileEdge, x + offset * Math.cos(turn), y + rise * (1 - row) + 0.10,
        z - offset * Math.sin(turn), 0.065, 0.04, depth, pitch, turn);
    }
  }
  parts.box('#894f3c', x + ridgeX * Math.cos(turn), y + rise + 0.08, z - ridgeX * Math.sin(turn),
    0.17, 0.14, depth + 0.03, 0, turn);
}

function arcadeFace(parts, width, y, z) {
  const arch = new THREE.Shape();
  arch.moveTo(-width / 2, y + 1.14);
  arch.lineTo(width / 2, y + 1.14);
  arch.lineTo(width / 2, y);
  const span = width / 3;
  for (let i = 0; i < 3; i++) {
    const right = width / 2 - span * i;
    arch.lineTo(right - 0.09, y);
    arch.lineTo(right - 0.09, y + 0.45);
    arch.quadraticCurveTo(right - span / 2, y + 1.13, right - span + 0.09, y + 0.45);
    arch.lineTo(right - span + 0.09, y);
    arch.lineTo(right - span, y);
  }
  const geometry = new THREE.ExtrudeGeometry(arch, { depth: 0.14, bevelEnabled: false, curveSegments: 5 });
  parts.add(geometry, cream, 0, 0, z);
}

export function addStreetResidence(group, level, owner, wallMaterial, windowMaterial) {
  const p = paintedParts();
  const roof = new THREE.Color(coral).lerp(new THREE.Color(owner ?? coral), 0.28);
  function wall(w, h, d, y, z = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMaterial);
    mesh.position.set(0, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function windows(storeys) {
    addFacadeWindows(group, windowMaterial, storeys, (x, y, z, turn) => {
      p.box(timber, x, y + 0.18, z, 0.40, 0.065, 0.086, 0, turn);
      p.box(teal, x, y - 0.18, z, 0.48, 0.08, 0.12, 0, turn);
      p.box(teal, x, y, z, 0.045, 0.33, 0.075, 0, turn);
    });
  }
  // Entrance step and threshold meet the centre of the gate at the edge of the plinth.
  p.box('#c99675', 0, 0.21, 1.19, 2.46, 0.18, 0.49);
  p.box(cream, 0, 0.17, 1.46, 1.01, 0.13, 0.20);
  if (level === 1) {
    const shell = wall(2.22, 1.46, 1.86, 0.87, -0.12);
    p.box(timber, 0, 0.67, 0.83, 0.62, 0.90, 0.11);
    for (const x of [-0.96, 0.96]) p.box(timber, x, 0.87, 1.28, 0.13, 1.20, 0.14);
    p.box(teal, 0, 1.45, 1.10, 2.40, 0.15, 0.76);
    gable(p, roof, 0, 1.62, -0.1, 2.73, 2.36, 0.88, -0.28);
    for (const z of [-1.17, 0.97]) p.add(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 10).rotateX(Math.PI / 2), teal, -0.27, 2.04, z);
    p.box(coral, 0.74, 2.07, -0.46, 0.34, 0.85, 0.36);
    p.box(cream, 0.74, 2.54, -0.46, 0.44, 0.11, 0.46);
    windows([[shell, [0.96]]]);
    group.add(p.finish('ridge-cottage'));
    return 2.71;
  }
  if (level === 2) {
    const lower = wall(2.42, 1.4, 2.30, 0.84);
    const upper = wall(2.12, 1.32, 2.02, 2.28, -0.08);
    p.box(timber, 0, 0.70, 1.15, 0.61, 0.94, 0.10);
    p.box(teal, 0, 1.60, 0, 2.62, 0.17, 2.48);
    p.box(cream, 0, 1.61, 1.18, 2.45, 0.17, 0.57);
    p.box(teal, 0, 2.00, 1.42, 2.32, 0.10, 0.11);
    for (const x of [-1.09, -0.69, 0, 0.69, 1.09]) p.box(cream, x, 1.83, 1.42, 0.09, 0.36, 0.09);
    for (const x of [-1.09, 1.09]) p.box(timber, x, 0.92, 1.37, 0.14, 1.24, 0.14);
    gable(p, roof, 0, 2.93, -0.08, 2.56, 2.57, 0.84, 0, Math.PI / 2);
    gable(p, teal, 0.39, 3.06, 0.58, 1.17, 1.19, 0.58);
    p.box(timber, 0.39, 3.25, 1.07, 0.25, 0.23, 0.06);
    windows([[lower, [0.94]], [upper, [2.20]]]);
    group.add(p.finish('balcony-villa'));
    return 3.99;
  }
  const shell = wall(2.54, 3.38, 2.22, 1.83, -0.07);
  p.box(timber, 0, 0.69, 1.06, 0.65, 0.92, 0.11);
  arcadeFace(p, 2.56, 0.28, 1.32);
  p.box(roof, 0, 1.46, 1.22, 2.71, 0.15, 0.61);
  for (const y of [2.44, 3.53]) p.box(cream, 0, y, -0.07, 2.66, 0.11, 2.34);
  p.box(roof, 0, 3.64, -0.07, 2.83, 0.16, 2.49);
  p.box(cream, 0, 3.75, -0.07, 2.64, 0.13, 2.31);
  const towerX = -0.42, towerZ = -0.29;
  p.add(new THREE.CylinderGeometry(0.61, 0.68, 0.80, 8), teal, towerX, 4.16, towerZ);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    p.box(cream, towerX + 0.63 * Math.sin(a), 4.16, towerZ + 0.63 * Math.cos(a), 0.09, 0.83, 0.09, 0, a);
  }
  p.add(new THREE.ConeGeometry(0.93, 0.76, 8), roof, towerX, 4.93, towerZ);
  p.add(new THREE.SphereGeometry(0.12, 8, 5), '#ffc567', towerX, 5.38, towerZ);
  windows([[shell, [0.93, 1.95, 2.99]]]);
  group.add(p.finish('arcade-belvedere'));
  return 5.52;
}
