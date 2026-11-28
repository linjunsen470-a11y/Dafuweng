import * as THREE from 'three';
import { paintedParts } from './PaintedParts.js';

const cream = '#ffe5b1', teal = '#397a75', wood = '#905d41', coral = '#cb6550', brass = '#e5a442';

function posts(p, span, build) {
  for (const side of [-1, 1]) build(span * side, side);
}

function roundPost(p, tint, x, y, z, top, bottom, height) {
  p.add(new THREE.CylinderGeometry(top, bottom, height, 10), tint, x, y, z);
}

function wharf(p, span) {
  posts(p, span, x => {
    p.box('#bdad94', x, .14, 0, .78, .28, .97);
    roundPost(p, wood, x, 1.94, 0, .17, .23, 3.55);
    for (const y of [.54, .77, 2.98]) roundPost(p, teal, x, y, 0, .235, .235, .12);
    roundPost(p, cream, x, 3.79, 0, .17, .20, .19);
  });
  p.box(wood, 0, 3.22, 0, 2 * span + .42, .18, .34);
  p.box(cream, 0, 3.35, 0, 2 * span + .55, .09, .42);
  for (const side of [-1, 1]) {
    const length = span - .28;
    const rise = .45;
    const flagX = span * .67;
    p.box('#b38050', side * (.28 + length / 2), 3.37 + rise / 2, 0, Math.hypot(length, rise), .09, .09,
      side * Math.atan(rise / length));
    p.profile([[-.22, 0], [.22, 0], [0, -.33]], side > 0 ? coral : teal, .08, side * flagX,
      3.37 + rise * (flagX - .28) / length, 0);
  }
  // A thick two-sided life ring remains recognizable along the wharf and across it.
  p.add(new THREE.TorusGeometry(.34, .105, 7, 20), coral, 0, 3.73, 0);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    p.add(new THREE.TorusGeometry(.34, .112, 7, 5, .40), cream, 0, 3.73, 0, angle - .20);
  }
}

function sailLanding(p, span) {
  posts(p, span, (x, side) => {
    p.add(new THREE.DodecahedronGeometry(.45).scale(.92, .45, 1.34), '#c6a986', x, .16, 0);
    p.add(new THREE.DodecahedronGeometry(.25).scale(.8, .62, 1.18), '#e1bd98', x + side * .15, .19, -.39);
    roundPost(p, wood, x, 1.98, 0, .10, .15, 3.76);
    roundPost(p, brass, x, 3.93, 0, .13, .15, .24);
  });
  p.box(teal, 0, 3.08, 0, 2 * span + .28, .13, .28);
  // Two solid, differently raked sails leave the upper opening visible from the reverse side.
  for (const side of [-1, 1]) {
    const top = side > 0 ? 4.63 : 4.28;
    const mast = span - .12;
    const sail = new THREE.Shape();
    sail.moveTo(side * mast, top);
    sail.quadraticCurveTo(side * mast * .53, 3.62, side * .14, 3.33);
    sail.quadraticCurveTo(side * mast * .54, 3.16, side * mast, 3.24);
    sail.closePath();
    const depth = .24;
    p.add(new THREE.ExtrudeGeometry(sail, { depth, curveSegments: 7, bevelEnabled: false }),
      side > 0 ? '#f6c479' : '#61b5ac', 0, 0, -depth / 2);
    p.box(cream, side * mast, (3.29 + top) / 2, 0, .075, top - 3.20, .30);
  }
}

function tramHall(p, span) {
  posts(p, span, (x, side) => {
    p.box('#aaa99b', x, .16, 0, .74, .32, 1.0);
    p.box(teal, x, 1.68, 0, .24, 2.91, .38);
    p.box(brass, x, 1.04, 0, .31, .12, .43);
    p.box(teal, x - side * .34, 2.95, 0, .94, .11, .23, side * -.54);
  });
  // An open clock gallery with a shallow stepped roof, as readable from the tracks as the square.
  p.box(teal, 0, 3.22, 0, span * 2 + .52, .22, 1.0);
  p.box(cream, 0, 3.38, 0, span * 2 + .64, .10, 1.06);
  p.box('#68a7a0', 0, 3.51, 0, span * 2 + .22, .20, .78);
  p.box(teal, 0, 3.79, 0, 1.04, .59, .66);
  p.add(new THREE.CylinderGeometry(.43, .43, .73, 20).rotateX(Math.PI / 2), brass, 0, 3.97, 0);
  for (const side of [-1, 1]) {
    p.add(new THREE.CylinderGeometry(.34, .34, .05, 20).rotateX(Math.PI / 2), cream, 0, 3.97, side * .373);
    p.box(teal, 0, 4.07, side * .412, .052, .24, .03);
    p.box(teal, .083 * side, 3.92, side * .412, .22, .048, .03, -side * .47);
  }
}

function brickGate(p, span) {
  posts(p, span, x => {
    p.box('#bb987e', x, .19, 0, .76, .38, .96);
    for (let row = 0; row < 9; row++) {
      const brick = row % 2 ? '#b8755e' : '#d58c6b';
      const y = .47 + row * .30;
      if (row < 3 || row > 5) p.box(brick, x, y, 0, .48, .29, .68);
      else for (const side of [-1, 1]) p.box(brick, x + side * .20, y, 0, .09, .29, .68);
    }
    for (const side of [-1, 1]) for (const half of [-1, 1]) {
      p.box(teal, x + side * .088, 1.68 + half * .20, 0, .052, .45, .39, side * half * .41);
    }
    p.box(cream, x, 3.03, 0, .65, .17, .81);
  });
  const voussoirs = 13;
  for (let i = 0; i < voussoirs; i++) {
    const angle = i * Math.PI / voussoirs, next = (i + 1) * Math.PI / voussoirs;
    const inner = a => [span * Math.cos(a), 3.06 + .91 * Math.sin(a)];
    const outer = a => [(span + .25) * Math.cos(a), 3.06 + 1.22 * Math.sin(a)];
    const key = i === (voussoirs - 1) / 2;
    p.profile([inner(angle), outer(angle), outer(next), inner(next)], key ? cream : i % 2 ? '#cb7759' : '#e69974',
      key ? .85 : .71, 0, 0, 0);
  }
}

function chimePergola(p, span) {
  posts(p, span, (x, side) => {
    for (let row = 0; row < 3; row++) {
      p.box(['#a3a68a', '#c6bb90', '#9d9d76'][row], x, .13 + row * .21, 0, .77 - row * .09, .23, 1.02 - row * .09);
    }
    p.box(wood, x, 1.92, 0, .24, 2.66, .33);
    for (const z of [-.41, .41]) {
      p.box('#769551', x + side * .05, 3.48, z, .62, .28, .35, side * .18);
    }
    const bell = new THREE.CylinderGeometry(.095, .175, .27, 8);
    p.box(wood, x - side * .37, 3.13, .40, .035, .13, .035);
    p.add(bell, brass, x - side * .37, 2.97, .40);
    p.box(cream, x - side * .37, 2.66, .40, .052, .35, .055);
  });
  for (const z of [-.41, .41]) p.box(wood, 0, 3.24, z, 2 * span + .45, .16, .14);
  for (let i = -3; i <= 3; i++) p.box('#b27e52', i * span / 3.1, 3.41, 0, .14, .16, 1.24);
  for (let i = -2; i <= 2; i++) {
    p.add(new THREE.DodecahedronGeometry(.35).scale(1.32, .64, 1.05), i % 2 ? '#78a45f' : '#90ad61',
      i * span * .39, 3.60, -.36);
  }
  for (const [x, y] of [[-.86, 3.55], [-.94, 3.30], [-.98, 3.06], [.92, 3.50]]) {
    p.add(new THREE.DodecahedronGeometry(.27).scale(1.1, 1, .83), '#648c58', x * span, y, .07);
    p.add(new THREE.IcosahedronGeometry(.105), '#f1aa60', x * span + .09, y + .08, .26);
  }
}

const landmarks = {
  'grand-bay': wharf, 'island-fork': sailLanding, 'city-loop': tramHall,
  'taiwan-loop': brickGate, 'fortune-crossroads': chimePergola
};

export function createDepartureLandmark(mapId, roadWidth) {
  const parts = paintedParts();
  (landmarks[mapId] || tramHall)(parts, roadWidth / 2 + .47);
  const mesh = parts.finish('departure-' + mapId);
  // Set the threshold into the outgoing street. On the two sharp corners this
  // keeps the inside support clear of pawns arriving from the transverse road.
  const cornerOffsets = { 'fortune-crossroads': 2.0, 'taiwan-loop': 1.75 };
  mesh.position.z = cornerOffsets[mapId] ?? 1.12;
  const group = new THREE.Group();
  group.name = 'road-start-arch';
  group.add(mesh);
  return group;
}
