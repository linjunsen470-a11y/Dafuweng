import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Batch the painted trim into one draw per plot; the lit windows keep their own material.
export function paintedParts() {
  const parts = [];
  function add(shape, color, x, y, z, roll = 0, turn = 0) {
    shape.rotateZ(roll).rotateY(turn).translate(x, y, z);
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    const tint = new THREE.Color(color);
    const rgb = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(geometry);
  }
  function box(color, x, y, z, w, h, d, roll = 0, turn = 0) {
    add(new THREE.BoxGeometry(w, h, d), color, x, y, z, roll, turn);
  }
  function profile(points, color, depth, x, y, z, turn = 0) {
    const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
    const solid = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    add(solid.translate(0, 0, -depth / 2), color, x, y, z, 0, turn);
  }
  function finish(name) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
    parts.forEach(part => part.dispose());
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { add, box, profile, finish };
}
