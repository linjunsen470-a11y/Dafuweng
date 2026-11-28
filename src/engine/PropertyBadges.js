import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getRichmanTexture } from './RichmanTextures.js';
import { BUILDINGS } from '../game/ContentRegistry.js';
import { propertyLimit } from '../game/GameRules.js';

const badgeTextureCache = new Map();
const signTextureCache = new Map();

function mergeTranslated(parts) {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

const commercialNames = new Map(BUILDINGS.map(building => [building.id, building.name]));
commercialNames.set('CHAIN_STORE', '连锁店');

function getBadgeTexture(ownerColor, level, buildingType) {
  const colorStr = new THREE.Color(ownerColor ?? '#ffaa00').getStyle();
  const key = `${colorStr}|${level}|${buildingType || 'RESIDENTIAL'}`;
  if (badgeTextureCache.has(key)) return badgeTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  const limit = propertyLimit(buildingType);
  const isMax = level >= limit;
  const commLabel = commercialNames.get(buildingType);
  const stars = level > 0 ? '★'.repeat(Math.min(limit, level)) : '';
  const text = commLabel
    ? `${commLabel} ${level}/${limit}`
    : (level === 0 ? '⚑ 空地' : stars);

  // Soft drop shadow
  ctx.beginPath();
  ctx.roundRect(12, 16, 232, 68, 34);
  ctx.fillStyle = 'rgba(34, 18, 6, 0.42)';
  ctx.fill();

  // Warm cream/gold thick pill border
  ctx.beginPath();
  ctx.roundRect(10, 10, 236, 68, 34);
  ctx.fillStyle = isMax ? '#ffe066' : '#fff7df';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#5c3310';
  ctx.stroke();

  // Owner color inner capsule
  ctx.beginPath();
  ctx.roundRect(18, 18, 220, 52, 26);
  ctx.fillStyle = colorStr;
  ctx.fill();

  // Glossy upper highlight
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(18, 18, 220, 52, 26);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(18, 18, 220, 20);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = commLabel
    ? '900 28px "Noto Sans SC", sans-serif'
    : (level >= 4 ? '900 32px sans-serif' : '900 34px "Noto Sans SC", sans-serif');
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(44, 22, 6, 0.85)';
  ctx.strokeText(text, 128, 46, 205);
  ctx.fillStyle = level > 0 && !commLabel ? '#ffe761' : '#ffffff';
  ctx.fillText(text, 128, 46, 205);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.sharedBoardTexture = true;
  badgeTextureCache.set(key, texture);
  return texture;
}

// Floating compact Richman-4 roof badge showing owner color + building type/stars.
export function createPropertyBadgeSprite(ownerColor, level, buildingType, topHeight) {
  const texture = getBadgeTexture(ownerColor, level, buildingType);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  const wide = commercialNames.has(buildingType) || level >= 4;
  sprite.scale.set(wide ? 2.15 : 1.72, 0.66, 1);
  sprite.position.set(0, topHeight + 0.62, 0);
  sprite.renderOrder = 12;
  sprite.userData.isOwnerBeacon = true;
  sprite.userData.isPropertyBadge = true;
  return sprite;
}

function getVacantSignTexture(districtColor, price, isBig) {
  const key = `${districtColor}|${price || 0}|${isBig ? 1 : 0}`;
  if (signTextureCache.has(key)) return signTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');

  // Wooden cartoon signboard
  ctx.fillStyle = '#fff6dc';
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 132, 20);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#7c4d21';
  ctx.stroke();

  // District color top strip
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(11, 11, 234, 122, 14);
  ctx.clip();
  ctx.fillStyle = districtColor || '#e69b38';
  ctx.fillRect(11, 11, 234, 52);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Noto Sans SC", sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(54, 30, 10, 0.72)';
  const tag = isBig ? '★ 商业空地' : '待售空地';
  ctx.strokeText(tag, 128, 38);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tag, 128, 38);

  ctx.font = '900 40px "Outfit", sans-serif';
  ctx.fillStyle = '#5c310d';
  ctx.fillText(price ? `$${price.toLocaleString()}` : 'FOR SALE', 128, 98);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.sharedBoardTexture = true;
  signTextureCache.set(key, texture);
  return texture;
}

export function createVacantSignboard(tile, districtColor) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#8f592c', roughness: 0.76 });
  const woodParts = [
    new THREE.CylinderGeometry(0.055, 0.065, 1.02, 8).translate(-0.52, 0.51, 0),
    new THREE.CylinderGeometry(0.055, 0.065, 1.02, 8).translate(0.52, 0.51, 0),
    new THREE.BoxGeometry(1.74, 0.98, 0.08).translate(0, 1.06, 0)
  ];
  const frame = new THREE.Mesh(mergeTranslated(woodParts), woodMat);

  const frontFace = new THREE.PlaneGeometry(1.68, 0.92).translate(0, 1.06, 0.045);
  const backFace = new THREE.PlaneGeometry(1.68, 0.92).rotateY(Math.PI).translate(0, 1.06, -0.045);
  const boardTex = getVacantSignTexture(districtColor, tile.price, tile.large);
  const faces = new THREE.Mesh(mergeTranslated([frontFace, backFace]), new THREE.MeshBasicMaterial({ map: boardTex }));
  group.add(frame, faces);
  return group;
}

// Warm cartoon stone plinth + crisp owner-colored territory border (zero dark cyber blue!).
export function createOwnerBasePlatform(ownerColor, large = false) {
  const group = new THREE.Group();
  const accent = new THREE.Color(ownerColor ?? '#ffaa00');
  const sizeX = large ? 4.3 : 3.2;
  const sizeZ = large ? 3.55 : 3.2;

  // Warm cream cobblestone foundation pad
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(sizeX, 0.14, sizeZ),
    new THREE.MeshStandardMaterial({
      map: getRichmanTexture('plaza', 1.6, 1.6),
      color: '#fff6de',
      roughness: 0.62,
      metalness: 0.04,
      emissive: accent,
      emissiveIntensity: 0.14
    })
  );
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  plinth.userData.isOwnerLight = true;
  group.add(plinth);

  // Merged owner-color border frame (1 draw call instead of 4)
  const borderMat = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.36,
    metalness: 0.08,
    emissive: accent,
    emissiveIntensity: 0.28
  });
  const t = 0.18;
  const barParts = [
    [0, sizeZ * 0.5 - t * 0.5, sizeX, t],
    [0, -sizeZ * 0.5 + t * 0.5, sizeX, t],
    [sizeX * 0.5 - t * 0.5, 0, t, sizeZ - t * 2],
    [-sizeX * 0.5 + t * 0.5, 0, t, sizeZ - t * 2]
  ].map(([x, z, w, d]) => new THREE.BoxGeometry(w, 0.18, d).translate(x, 0.11, z));
  const borderMesh = new THREE.Mesh(mergeTranslated(barParts), borderMat);
  borderMesh.userData.isOwnerBeacon = true;
  group.add(borderMesh);

  // Merged corner lantern posts & caps (2 draw calls instead of 8)
  const postParts = [];
  const capParts = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (sizeX * 0.45);
      const pz = sz * (sizeZ * 0.45);
      postParts.push(new THREE.CylinderGeometry(0.08, 0.1, 0.48, 8).translate(px, 0.32, pz));
      capParts.push(new THREE.SphereGeometry(0.11, 8, 6).translate(px, 0.58, pz));
    }
  }
  const posts = new THREE.Mesh(mergeTranslated(postParts), new THREE.MeshStandardMaterial({ color: '#fff8e7', roughness: 0.5 }));
  posts.userData.isOwnerBeacon = true;
  const caps = new THREE.Mesh(mergeTranslated(capParts), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.92 }));
  caps.userData.isOwnerBeacon = true;
  group.add(posts, caps);
  return group;
}

export function applyPropertyLighting(group, night) {
  group.traverse(node => {
    if (node.userData.isWindow) node.material.emissiveIntensity = night ? 1.6 : 0.35;
    if (node.userData.isOwnerLight) node.material.emissiveIntensity = night ? 0.85 : 0.16;
    if (node.userData.isOwnerBeacon && !node.userData.isPropertyBadge) node.material.opacity = night ? 1 : 0.86;
    if (node.userData.isBuildingStandee) node.material.color.set(night ? '#9aa8c8' : '#ffffff');
  });
}
