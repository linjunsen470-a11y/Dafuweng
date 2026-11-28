import * as THREE from 'three';

import { ISLAND_OUTLINE } from '../game/HarborCoastline.js';
import { createTidalShelves } from './TidalLandscape.js';
export { ISLAND_OUTLINE };

export const COAST_WATER_Y = -.58;
const shape = () => new THREE.Shape(ISLAND_OUTLINE.map(([x,z])=>new THREE.Vector2(x,-z)));
export function createIslandSurfaceGeometry() {
 const geometry=new THREE.ShapeGeometry(shape());
 const p=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+71)/142,(p.getY(i)+43)/92);
 uv.needsUpdate=true;return geometry;
}
export function createIslandCoast() {
 const group=new THREE.Group();group.name='original-island-coast';
 // The outward slope closes the island down to the sea. Its submerged interior needs no back wall or floor.
 const core=new THREE.Mesh(new THREE.ShapeGeometry(shape()),new THREE.MeshStandardMaterial({color:'#8d9d86',roughness:1}));
 core.name='city-island-core';core.rotation.x=-Math.PI/2;core.position.y=-.105;core.receiveShadow=true;group.add(core);
 const vertices=[],colors=[];const rock=new THREE.Color('#94a18c'),sand=new THREE.Color('#dcc795'),wetRock=new THREE.Color('#728f88'),wetSand=new THREE.Color('#b5b49a');
 const push=(point,outer)=>{const [x,z]=point;vertices.push(outer?x*1.065:x,outer?-.72:-.105,outer?-3+(z+3)*1.065:z);const amount=THREE.MathUtils.clamp((z-15)/20,0,1),c=(outer?wetRock:rock).clone().lerp(outer?wetSand:sand,amount);colors.push(c.r,c.g,c.b);};
 for(let i=0;i<ISLAND_OUTLINE.length;i++){
  const a=ISLAND_OUTLINE[i],b=ISLAND_OUTLINE[(i+1)%ISLAND_OUTLINE.length];
  push(a,false);push(b,false);push(a,true);push(b,false);push(b,true);push(a,true);
 }
 const slopeGeometry=new THREE.BufferGeometry();slopeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));slopeGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));slopeGeometry.computeVertexNormals();
 const slope=new THREE.Mesh(slopeGeometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));slope.name='island-coast-slope';slope.receiveShadow=true;group.add(slope);
 const cove = ISLAND_OUTLINE.filter(([x,z]) => x < -34 && z >= 10);
 group.add(createTidalShelves(cove, 'grand-bay'));
 return group;
}
