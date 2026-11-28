import * as THREE from 'three';
import { createDepartureLandmark } from './DepartureLandmarks.js';
import { addRoutePavingMarks } from './RoutePavingMarks.js';

// The curb courses stop short of the next tile, leaving one quiet joint per step.
export function addPathFlowGuides(group, map, width) {
  const tiles = new Map(map.tiles.map(tile => [tile.id, tile]));
  const undirectedEdges = [];
  const seenUndirected = new Set();

  for (const tile of map.tiles) {
    if (!tile.position) continue;
    for (const nextId of tile.next || []) {
      const next = tiles.get(nextId);
      if (!next?.position) continue;
      const dx = next.position.x - tile.position.x;
      const dz = next.position.z - tile.position.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.5) continue;
      const edgeKey = Math.min(tile.id, nextId) + ':' + Math.max(tile.id, nextId);
      if (!seenUndirected.has(edgeKey)) {
        seenUndirected.add(edgeKey);
        undirectedEdges.push({ from: tile, to: next, dx, dz, length, angle: Math.atan2(dx, dz) });
      }
    }
  }

  if (!undirectedEdges.length) return;

  // 1. Crisp warm-cream inner curb highlight stripes along both sides of the cobblestone boulevard.
  const stripeGeo = new THREE.BoxGeometry(0.11, 0.026, 1);
  const stripeMat = new THREE.MeshBasicMaterial({ color: '#f3deaf', toneMapped: false });
  const stripes = new THREE.InstancedMesh(stripeGeo, stripeMat, undirectedEdges.length * 2);
  stripes.name = 'road-edge-stripes';
  const dummy = new THREE.Object3D();
  const halfOffset = Math.max(0.9, width * 0.46);
  let idx = 0;
  for (const edge of undirectedEdges) {
    const cx = edge.from.position.x + edge.dx * 0.5;
    const cz = edge.from.position.z + edge.dz * 0.5;
    const nx = -edge.dz / edge.length;
    const nz = edge.dx / edge.length;
    for (const side of [-1, 1]) {
      dummy.position.set(cx + nx * halfOffset * side, 0.212, cz + nz * halfOffset * side);
      dummy.rotation.set(0, edge.angle, 0);
      dummy.scale.set(1, 1, Math.max(.35, edge.length - .48));
      dummy.updateMatrix();
      stripes.setMatrixAt(idx++, dummy.matrix);
    }
  }
  stripes.instanceMatrix.needsUpdate = true;
  group.add(stripes);

  addRoutePavingMarks(group, map, width);

  // The departure station faces the first legal step from the actual start.
  const startTile = map.tiles.find(t => t.type === 'START' && t.position);
  const nextStart = startTile && tiles.get(startTile.next?.[0]);
  if (startTile?.position && nextStart?.position) {
    const arch = createDepartureLandmark(map.id, width);
    arch.position.set(startTile.position.x, 0.2, startTile.position.z);
    arch.rotation.y = Math.atan2(nextStart.position.x - startTile.position.x, nextStart.position.z - startTile.position.z);
    group.add(arch);
  }
}

// Builds a vivid Richman-4 style linked street ribbon connecting adjacent owned lots.
export function createStreetLinkRibbon(a, b, ownerColor) {
  const group = new THREE.Group();
  const dist = a.distanceTo(b);
  const angle = Math.atan2(b.x - a.x, b.z - a.z);
  const mid = a.clone().lerp(b, 0.5);

  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.06, dist),
    new THREE.MeshBasicMaterial({ color: '#fff6d1', transparent: true, opacity: 0.94 })
  );
  backing.position.set(mid.x, mid.y + 0.09, mid.z);
  backing.rotation.y = angle;

  const core = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, dist),
    new THREE.MeshBasicMaterial({ color: ownerColor, transparent: true, opacity: 0.96 })
  );
  core.position.set(mid.x, mid.y + 0.11, mid.z);
  core.rotation.y = angle;

  group.add(backing, core);
  return group;
}
