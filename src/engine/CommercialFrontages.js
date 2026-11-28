import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintedParts } from './PaintedParts.js';

const linen = '#ffe4b3', coral = '#d16c4d', brass = '#d09a51', timber = '#80503b', teal = '#3e827a';

// Front doors face the road (+Z). Set the main wall back to fit the trading and drop-off areas on the lot.
export const COMMERCIAL_SETBACK = .52;

function market(paint, pane, width, face) {
  const bay = width / 3;
  for (const i of [-1, 0, 1]) {
    const x = i * bay;
    pane(x, .70, face + .04, bay * .82, 1.02, .10);
    paint.box(timber, x, .28, face + .10, bay * .85, .13, .20);
    paint.box(linen, x - bay * .5 + .09, .79, face + .13, .16, 1.28, .27);
    if (i !== 0) {
      paint.box(brass, x, .79, face + .105, .045, .81, .04);
      paint.box(linen, x, .94, face + .105, bay * .81, .05, .05);
    }
  }
  // A full-width fabric awning shades three separate counters.
  for (let i = 0; i < 9; i++) {
    const stripe = width / 9;
    const x = -.5 * width + stripe * (i + .5);
    const dye = i % 2 ? linen : coral;
    const cloth = new THREE.BoxGeometry(stripe, .10, .85).rotateX(.38);
    paint.add(cloth, dye, x, 1.46, face + .37);
    paint.box(dye, x, 1.21, face + .75, stripe, .18, .10);
  }
}

function hotel(paint, pane, width, face, height) {
  const span = width * .57;
  pane(0, .73, face + .05, span * .71, 1.12, .10);
  paint.box(brass, 0, .73, face + .13, .09, 1.12, .09);
  paint.box(brass, 0, 1.03, face + .13, span * .71, .075, .08);
  // Paired lanterns frame an open-sided carriage porch.
  for (const side of [-1, 1]) {
    const x = side * span * .43;
    paint.add(new THREE.CylinderGeometry(.10, .15, 1.38, 8), linen, x, .83, face + .76);
    paint.box(timber, x, .25, face + .76, .29, .22, .24);
    paint.add(new THREE.SphereGeometry(.15, 8, 6), '#ffe49a', x, 1.77, face + .74);
  }
  paint.box(teal, 0, 1.53, face + .38, span, .19, .89);
  paint.box(brass, 0, 1.66, face + .38, span + .04, .09, .92);
  for (let y = 2.05; y < height; y += 1.20) {
    for (const side of [-1, 1]) {
      const x = width * .32 * side;
      paint.box(linen, x, y - .25, face + .11, width * .29, .13, .34);
      paint.box(teal, x, y + .03, face + .25, width * .29, .07, .065);
      for (const baluster of [-.10, 0, .10]) paint.box(brass, x + width * baluster, y - .09, face + .25, .055, .26, .07);
    }
  }
}

function laboratory(paint, pane, width, depth, coreWidth, height, face) {
  // The glass workshop steps down on the east side, exposing the tall observatory wall.
  const wingWidth = width - coreWidth, x = (width - wingWidth) / 2;
  const front = face + .40, back = -depth / 2 + .12;
  const length = front - back, middle = (front + back) / 2;
  const eave = height * .56;
  pane(x, (eave + .16) / 2, middle, wingWidth, eave - .16, length);
  paint.box(teal, x, .28, middle, wingWidth + .06, .27, length + .06);
  for (const side of [-1, 1]) paint.box(teal, x + side * wingWidth / 2, eave / 2, front, .09, eave, .10);
  for (const y of [eave * .56, eave]) paint.box(linen, x, y, front + .015, wingWidth, .075, .09);
  const brace = new THREE.BoxGeometry(.08, Math.hypot(wingWidth, eave * .44), .07)
    .rotateZ(-Math.atan2(wingWidth, eave * .44));
  paint.add(brace, teal, x, eave * .78, front + .055);
  const bay = length / 3;
  for (let i = 0; i < 3; i++) {
    const z = back + (i + .5) * bay;
    const blade = new THREE.BoxGeometry(wingWidth + .14, .11, bay * 1.08).rotateX(-.37);
    paint.add(blade, linen, x, eave + .13, z);
    paint.box(teal, x + wingWidth / 2, eave / 2 + .05, z - bay * .44, .10, eave, .10);
  }
  pane(-width * .19, .69, face + .055, coreWidth * .45, .99, .11);
  paint.box(teal, -width * .19, 1.29, face + .15, coreWidth * .52, .14, .39);
}

export function addCommercialFrontage(group, type, width, depth, coreWidth, height, glass) {
  const face = depth / 2 - COMMERCIAL_SETBACK;
  const paint = paintedParts();
  const panes = [];
  function pane(x, y, z, w, h, d) {
    panes.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  if (type === 'MALL') market(paint, pane, width, face);
  else if (type === 'HOTEL') hotel(paint, pane, width, face, height);
  else laboratory(paint, pane, width, depth, coreWidth, height, face);

  const glazing = new THREE.Mesh(mergeGeometries(panes), glass);
  panes.forEach(piece => piece.dispose());
  glazing.castShadow = glazing.receiveShadow = true;
  group.add(glazing, paint.finish('street-front-' + type.toLowerCase()));
}
