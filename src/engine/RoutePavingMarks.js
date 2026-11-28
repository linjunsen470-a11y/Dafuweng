import * as THREE from 'three';
import { MapRuntime } from '../game/MapRuntime.js';
import { routeChoiceColor } from '../game/QuayRoutes.js';

function stepMark() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -.56);
  shape.lineTo(.45, -.01);
  shape.lineTo(.27, .15);
  shape.lineTo(0, -.13);
  shape.lineTo(-.27, .15);
  shape.lineTo(-.45, -.01);
  shape.closePath();
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

function batch(group, name, geometry, capacity) {
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function commit(batch, count) {
  batch.count = count;
  batch.visible = count > 0;
  batch.instanceMatrix.needsUpdate = true;
  if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
  if (count) batch.computeBoundingSphere();
}

// Sparse inlays use the same live graph as a movement command. A lock can
// remove an outlet; reversing turns a former merge into the new junction.
export function addRoutePavingMarks(group, map, width) {
  const initial = new MapRuntime(map);
  const edgeCount = map.tiles.reduce((total, tile) => total + (tile.next?.length || 0), 0);
  const maxForks = Math.max(...[1, -1].map(direction => map.tiles.reduce((total, tile) => {
    const exits = initial.getNextOptions(tile.id, direction).length;
    return total + (exits > 1 ? 2 * exits - 1 : 0);
  }, 0)));
  const arrows = batch(group, 'road-flow-chevrons', stepMark(), edgeCount);
  // An open arc covers only the rim facing a real exit. +Z is the local forward direction.
  const arc = maxForks ? batch(group, 'road-fork-rings', new THREE.RingGeometry(
    width * .53, width * .63, 12, 1, -Math.PI / 2 - .42, .84
  ).rotateX(-Math.PI / 2), maxForks) : null;
  const stamp = new THREE.Object3D();
  const ink = new THREE.Color(), plain = new THREE.Color('#8b6b4b');
  const harborArrows = group.children.filter(mesh => mesh.userData.forkDirection);
  const harborByEdge = new Map(harborArrows.map(mesh => {
    const { from, to } = mesh.userData.forkDirection;
    return [from + '/' + to, mesh];
  }));
  let previousTopology, previousDirection;

  group.syncRouteMarkings = (runtime = initial, direction = 1) => {
    if (runtime?.definition.id !== map.id || (previousTopology === runtime.predecessors && direction === previousDirection)) return;
    previousTopology = runtime.predecessors;
    previousDirection = direction;
    for (const mesh of harborArrows) mesh.visible = false;
    let arrowIndex = 0, arcIndex = 0;
    for (const tile of map.tiles) {
      const options = runtime.getNextOptions(tile.id, direction);
      const from = tile.position;
      if (!from) continue;
      const exits = options.map(id => {
        const to = runtime.getTile(id)?.position;
        if (!to) return null;
        const dx = to.x - from.x, dz = to.z - from.z;
        const length = Math.hypot(dx, dz);
        return length >= .5 ? { dx, dz, length, angle: Math.atan2(dx, dz) } : null;
      });
      options.forEach((id, index) => {
        const exit = exits[index];
        if (!exit) return;
        const { dx, dz, length, angle } = exit;
        const fork = options.length > 1;
        const tint = fork ? ink.set(routeChoiceColor(map.id, tile.id, id, index)) : plain;
        // A short lane and an express lane can share a bearing (e.g. tile 25).
        // Separate their inlays sideways without pointing across the street.
        const aligned = exits.some((other, j) => j !== index && other && Math.cos(other.angle - angle) > .96);
        const lane = aligned ? (index === 0 ? -.20 : .20) * width : 0;
        const x = from.x + lane * dz / length, z = from.z - lane * dx / length;
        const harborTip = fork && direction >= 0 && harborByEdge.get(tile.id + '/' + id);
        if (harborTip) {
          harborTip.visible = true;
          harborTip.material.color.copy(tint);
        } else {
          const distance = fork ? Math.min(length * .60, width * .80) : length * .50;
          stamp.position.set(x + distance * dx / length, .251, z + distance * dz / length);
          stamp.rotation.set(0, angle, 0);
          stamp.scale.setScalar(fork ? .95 : .58);
          stamp.updateMatrix();
          arrows.setMatrixAt(arrowIndex, stamp.matrix);
          arrows.setColorAt(arrowIndex++, tint);
        }
        if (!fork || !arc) return;
        // One broad collar for the first route, two shorter cuts for the alternate.
        const split = index !== 0;
        for (const turn of split ? [-.25, .25] : [0]) {
          stamp.position.set(x, .246, z);
          stamp.rotation.set(0, angle + turn, 0);
          stamp.scale.set(split ? .46 : 1, 1, 1);
          stamp.updateMatrix();
          arc.setMatrixAt(arcIndex, stamp.matrix);
          arc.setColorAt(arcIndex++, tint);
        }
      });
    }
    commit(arrows, arrowIndex);
    if (arc) commit(arc, arcIndex);
  };
  group.syncRouteMarkings();
}
