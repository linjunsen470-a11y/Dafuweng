import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function batch(parts, material) {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  for (const geometry of parts) geometry.dispose();
  return mesh;
}

// Fit the windows to the actual wall at each storey, including a recessed upper floor.
export function addFacadeWindows(group, material, storeys, addFrame) {
  const panes = [];
  for (const [wall, heights] of storeys) {
    const { width, depth } = wall.geometry.parameters;
    const { x, z } = wall.position;
    for (const y of heights) {
      for (const face of [-1, 1]) {
        for (const column of [-0.28, 0.28]) {
          const windowX = x + width * column, windowZ = z + depth * column;
          const frontZ = z + face * depth / 2, sideX = x + face * width / 2;
          panes.push(
            new THREE.BoxGeometry(0.32, 0.36, 0.06)
              .translate(windowX, y, frontZ),
            new THREE.BoxGeometry(0.06, 0.36, 0.32)
              .translate(sideX, y, windowZ)
          );
          addFrame?.(windowX, y, frontZ, 0);
          addFrame?.(sideX, y, windowZ, Math.PI / 2);
        }
      }
    }
  }
  const mesh = batch(panes, material);
  mesh.userData.isWindow = true;
  group.add(mesh);
}

// The fifth storey has a slim signal mast. The sixth replaces it with an observatory.
export function addTowerCrown(group, level, glass, brass) {
  if (level < 6) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 1.35, 8), brass);
    mast.position.y = 8.84;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), new THREE.MeshBasicMaterial({ color: '#fff3a1' }));
    lamp.position.y = 9.58;
    lamp.userData.isBeacon = true;
    group.add(mast, lamp);
    return 9.84;
  }

  const radius = 1.10;
  const springY = 8.70;
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass
  );
  shell.position.y = springY;
  shell.castShadow = true;
  // Two meridians meet above a circular gallery. From the back and sides the
  // silhouette still reads as a dome without relying on a billboard.
  const rim = new THREE.CylinderGeometry(radius + 0.04, 0.81, 0.50, 24).translate(0, springY - 0.25, 0);
  const meridian = new THREE.TorusGeometry(radius + 0.015, 0.072, 6, 20, Math.PI);
  const crossMeridian = meridian.clone().rotateY(Math.PI / 2);
  const finial = new THREE.SphereGeometry(0.26, 4, 2)
    .scale(1, 1.6, 1).translate(0, springY + radius + 0.32, 0);
  const brasswork = batch([rim, meridian.translate(0, springY, 0), crossMeridian.translate(0, springY, 0), finial], brass);
  brasswork.castShadow = true;
  group.add(shell, brasswork);
  return springY + radius + 0.74;
}
