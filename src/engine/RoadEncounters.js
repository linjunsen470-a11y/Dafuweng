import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cream = '#fff0bb';
const brass = '#e5ab49';
const enamel = '#347f79';
const ink = '#704b38';

function parcel(add, box) {
  box(0, .39, 0, 1.08, .78, .92, '#d75549');
  box(0, .81, 0, 1.18, .17, 1.02, '#f18058');
  box(0, .45, 0, .19, .90, 1.03, cream);
  box(0, .45, 0, 1.19, .90, .17, cream);
  for (const side of [-1, 1]) {
    const loop = new THREE.TorusGeometry(.24, .07, 5, 14)
      .scale(1.1, .65, 1).rotateZ(side * .46);
    add(loop, cream, side * .24, 1.04, 0);
  }
  box(0, .96, 0, .19, .17, .23, brass);
}

function ticketChest(add, box) {
  box(0, .36, 0, 1.22, .64, .80, enamel);
  box(0, .09, 0, 1.27, .13, .85, brass);
  box(0, .68, 0, 1.29, .14, .86, brass);
  box(0, .76, 0, .91, .04, .17, ink);
  box(0, .47, .41, .25, .20, .06, cream);

  // A ticket sticks out of the slot. Bite marks at either end read from both sides.
  const ticket = new THREE.Shape();
  ticket.moveTo(-.44, -.32);
  ticket.lineTo(.44, -.32);
  ticket.lineTo(.44, -.10);
  ticket.quadraticCurveTo(.22, 0, .44, .10);
  ticket.lineTo(.44, .32);
  ticket.lineTo(-.44, .32);
  ticket.lineTo(-.44, .10);
  ticket.quadraticCurveTo(-.22, 0, -.44, -.10);
  ticket.closePath();
  const paper = new THREE.ExtrudeGeometry(ticket, { depth: .07, bevelEnabled: false, curveSegments: 4 });
  add(paper.rotateZ(-.16), cream, 0, 1.02, -.03);
  const stamp = new THREE.CylinderGeometry(.11, .11, .083, 8).rotateX(Math.PI / 2);
  add(stamp, enamel, 0, 1.10, 0);
}

function clockworkDog(add, box) {
  for (const x of [-.43, .37]) {
    for (const z of [-.22, .22]) {
      box(x, .24, z, .16, .39, .17, ink);
      box(x + .04, .09, z, .26, .16, .22, brass);
    }
  }
  box(-.06, .62, 0, 1.04, .55, .53, '#ce7847');
  box(.29, .66, 0, .16, .57, .56, enamel);
  box(.47, .91, 0, .47, .51, .53, brass);
  box(.74, .82, 0, .31, .19, .39, cream);
  box(.90, .87, 0, .09, .14, .26, ink);
  for (const side of [-1, 1]) {
    const ear = new THREE.ConeGeometry(.16, .39, 4).rotateZ(.23);
    add(ear, '#a34f35', .39, 1.29, side * .17);
    box(.57, .99, side * .27, .12, .11, .04, enamel);
  }
  const tail = new THREE.BoxGeometry(.16, .50, .16).rotateZ(.57);
  add(tail, brass, -.65, .89, 0);
}

// A single vertex-coloured mesh per encounter keeps the board affordable on phones.
export function createRoadEncounter(type) {
  const pieces = [];
  function add(geometry, color, x, y, z) {
    geometry.translate(x, y, z);
    if (geometry.index) {
      const indexed = geometry;
      geometry = indexed.toNonIndexed();
      indexed.dispose();
    }
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  function box(x, y, z, width, height, depth, color) {
    add(new THREE.BoxGeometry(width, height, depth), color, x, y, z);
  }

  if (type === 'GIFT_BOX') parcel(add, box);
  else if (type === 'COUPON_CHEST') ticketChest(add, box);
  else if (type === 'DOG') clockworkDog(add, box);
  else {
    // Loaded games may also contain a visitor. Keep a simple marker for unknown types.
    const colors = { TIME_BOMB: ['#995437', brass], GOD: ['#58b8ad', cream], NPC: [enamel, cream] };
    const [primary, accent] = colors[type] || [ink, cream];
    if (type === 'TIME_BOMB') add(new THREE.SphereGeometry(.45, 14, 12), primary, 0, .45, 0);
    else box(0, .40, 0, .8, .8, .8, primary);
    add(new THREE.ConeGeometry(.2, .45, 8), accent, 0, 1, 0);
  }

  const geometry = mergeGeometries(pieces);
  pieces.forEach(piece => piece.dispose());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 }));
  mesh.name = 'road-encounter-' + type.toLowerCase();
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
