import * as THREE from 'three';
import { paintedParts } from './PaintedParts.js';

const cream = '#fff1cd', ink = '#344d50', coral = '#d5684b', brass = '#e0a648', teal = '#347f7e';

// Local +Z faces the pavement. The folded canopy reads from above and its seal
// is repeated on both ends, so players approaching from either street see it.
function newsStand(parts, hasBody, civic) {
  const y = civic ? 2.59 : 1.62;
  const spread = civic ? 1.20 : 0.72;
  if (!hasBody) {
    parts.box(ink, 0, 0.10, 0, 1.22, 0.20, 1.03);
    parts.box(coral, 0, 0.43, 0, 0.92, 0.62, 0.71);
  }
  if (!civic || !hasBody) {
    for (const x of [-0.50, 0.50]) {
      parts.box(teal, x, y / 2 + 0.08, -0.14, 0.12, y + 0.13, 0.16);
      parts.box(ink, x, 0.97, 0, 0.11, 0.80, 0.52);
    }
    parts.box(teal, 0, y + 0.14, -0.14, 1.14, 0.14, 0.18);
    for (const side of [-1, 1]) {
      parts.box(teal, 0, 0.97, side * 0.24, 1.10, 0.81, 0.10);
      parts.box(cream, 0, 0.97, side * 0.30, 0.90, 0.63, 0.045);
      parts.box(coral, -0.24, 1.02, side * 0.34, 0.29, 0.30, 0.04, -0.09);
      for (const row of [0.85, 1.00, 1.15]) parts.box(ink, 0.19, row, side * 0.34, 0.34, 0.04, 0.026);
    }
  }
  const leaf = [[-1, 0.35], [-0.52, 0.48], [0, 0.17], [0.52, 0.48], [1, 0.35],
    [1, 0.13], [0.54, 0.23], [0, -0.05], [-0.54, 0.23], [-1, 0.13]];
  const profile = leaf.map(([x, h]) => [x * spread, h]);
  parts.profile(profile, coral, 1.12, 0, y, 0);
  parts.profile(profile.map(([x,h]) => [x * 0.97, h + 0.065]), cream, 1.06, 0, y, 0);
  for (const z of [-0.55, 0.55]) {
    parts.box(teal, 0, y + 0.12, z, 0.41, 0.41, 0.07, Math.PI / 4);
    parts.box(brass, 0, y + 0.12, z * 1.07, 0.18, 0.18, 0.04, Math.PI / 4);
  }
  parts.box(ink, -0.39, y + 0.55, -0.22, 0.075, 0.65, 0.075);
  parts.profile([[-0.03,-0.08], [-0.03,0.23], [0.53,0.11], [0.36,0.01], [0.53,-0.08]], teal, 0.055, -0.38, y + 0.67, -0.22);
  return parts.finish('folded-gazette-canopy');
}

function couponPress(parts, amount) {
  const paper = amount >= 50 ? '#ffc95a' : cream;
  parts.box(ink, 0, 0.09, 0, 1.30, 0.18, 1.06);
  parts.box(teal, -0.05, 0.62, 0, 1.10, 0.90, 0.84);
  parts.box(coral, -0.05, 1.13, 0, 1.25, 0.17, 0.97);
  for (const side of [-1, 1]) {
    parts.box(cream, -0.04, 0.78, side * 0.43, 0.72, 0.18, 0.06);
    parts.box(ink, -0.04, 0.80, side * 0.47, 0.53, 0.07, 0.035);
    parts.box(brass, -0.04, 0.58, side * 0.49, 0.46, 0.22, 0.045, -0.10);
  }
  // A perforated strip comes off the roller and folds upwards in a broad S.
  parts.add(new THREE.CylinderGeometry(0.25, 0.25, 0.84, 12).rotateZ(Math.PI / 2), ink, -0.08, 1.42, 0.02);
  const strip = [[-0.19,1.45], [0.12,1.61], [0.25,1.87], [0.03,2.17], [-0.01,2.56],
    [-0.13,2.56], [-0.09,2.14], [0.13,1.86], [0.03,1.68], [-0.23,1.53]];
  parts.profile(strip, paper, 0.68, -0.08, 0, 0, Math.PI / 2);
  for (const x of [-0.46, 0.30]) parts.profile(strip, coral, 0.08, x, 0, 0, Math.PI / 2);
  for (const x of [-0.29, -0.08, 0.13]) parts.box(ink, x, 2.44, 0.052, 0.10, 0.045, 0.15);
  const wheel = new THREE.TorusGeometry(0.31, 0.065, 6, 16).rotateY(Math.PI / 2);
  parts.add(wheel, brass, 0.57, 1.36, 0.02);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3;
    parts.add(new THREE.BoxGeometry(0.07, 0.57, 0.07).rotateX(a), brass, 0.57, 1.36, 0.02);
  }
  parts.box(ink, 0.64, 1.57, 0.23, 0.18, 0.11, 0.11);
  return parts.finish('coupon-ribbon-press');
}

function lotteryDrum(parts, hasBody) {
  if (!hasBody) {
    parts.box(cream, 0, 0.09, 0, 2.62, 0.18, 2.35);
    parts.box(coral, 0, 1.04, 0, 2.05, 1.78, 1.75);
    for (const z of [-0.91, 0.91]) {
      parts.box(ink, 0, 1.28, z, 1.49, 0.86, 0.09);
      parts.box(cream, 0, 0.86, 1.02 * z, 1.85, 0.12, 0.46);
    }
    parts.box(teal, 0, 2.04, 0, 2.55, 0.23, 2.32);
    parts.box(cream, 0, 2.29, 0, 1.73, 0.30, 1.54);
  }
  const y = 3.27, radius = 0.75;
  parts.box(ink, 0, 2.49, 0, 1.99, 0.15, 0.82);
  for (const x of [-0.82, 0.82]) {
    parts.profile([[-0.31,0], [0,0.89], [0.31,0]], teal, 0.17, x, 2.51, 0, Math.PI / 2);
  }
  parts.add(new THREE.CylinderGeometry(0.085, 0.085, 1.93, 10).rotateZ(Math.PI / 2), brass, 0, y, 0);
  for (let i = 0; i < 3; i++) {
    parts.add(new THREE.TorusGeometry(radius, 0.056, 6, 24), brass, 0, y, 0, 0, i * Math.PI / 3);
  }
  parts.add(new THREE.TorusGeometry(radius, 0.075, 6, 24).rotateX(Math.PI / 2), ink, 0, y, 0);
  for (const [x, h, z, color] of [[-0.27,-0.24,0.14,coral], [0.25,-0.24,0.13,cream], [0.04,0.14,-0.16,teal]]) {
    parts.add(new THREE.SphereGeometry(0.24, 12, 8), color, x, y + h, z);
  }
  return parts.finish('lantern-lottery-drum');
}

export function createStreetServiceLandmark(tile, art, harborSite) {
  const group = new THREE.Group();
  const parts = paintedParts();
  const civic = harborSite?.model === 'civic_notice';
  const source = tile.type === 'LOTTERY' ? 'harbor_lottery' : tile.type === 'CHANCE' ? (civic ? 'civic_notice' : 'board_news') : null;
  const model = source && art?.clone(source);
  if (model) {
    // Preserve the quantized source node's own translation and scale. Shrink the
    // news kiosk on its outer carrier so it fits between the road and the next lot.
    const body = new THREE.Group();
    if (source === 'board_news') body.scale.setScalar(0.40);
    body.add(model);
    group.add(body);
    group.name = source;
    group.userData.originalModel = source;
  }
  const marker = tile.type === 'LOTTERY' ? lotteryDrum(parts, Boolean(model))
    : tile.type === 'CHANCE' ? newsStand(parts, Boolean(model), civic)
    : couponPress(parts, tile.couponAmount);
  group.add(marker);
  group.userData.isStaticFacility = true;
  group.userData.serviceTile = tile.id;
  return group;
}
