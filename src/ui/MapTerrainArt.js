import { ISLAND_OUTLINE, traceTideIslandShore } from '../game/HarborCoastline.js';

function polygon(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function oval(ctx, x, z, rx, rz, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, z, rx, rz, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function rect(ctx, x, z, w, d, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, z, w, d);
}

// A south wall and two roof planes keep even a four-pixel building legible.
function roof(ctx, x, z, w, d, color, angle = 0) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(angle);
  rect(ctx, -w * .46, -d * .22, w * .92, d, '#e3bb89');
  for (const bay of [-.25, .16]) rect(ctx, bay * w, d * .48, w * .14, d * .23, '#8e8170');
  polygon(ctx, [[-w * .51, d * .47], [-w * .49, -d * .38], [-w * .35, -d * .59],
    [w * .36, -d * .59], [w * .49, -d * .38], [w * .51, d * .47]], color);
  polygon(ctx, [[-w * .33, -d * .1], [w * .34, -d * .1], [w * .51, d * .47], [-w * .51, d * .47]], '#76544032');
  rect(ctx, -w * .33, -d * .15, w * .67, d * .10, '#ffedc7');
  ctx.restore();
}

function terrace(ctx, x, z, w, d, angle) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(angle);
  oval(ctx, 0, 0, w, d, '#d6b785');
  oval(ctx, 0, -.08 * d, w * .93, d * .83, '#9cb778');
  ctx.strokeStyle = '#e1da94';
  ctx.lineWidth = d * .12;
  for (const row of [-.42, 0, .42]) {
    ctx.beginPath();
    ctx.moveTo(-w * .72, row * d);
    ctx.quadraticCurveTo(-w * .14, (row - .24) * d, w * .74, (row + .04) * d);
    ctx.stroke();
  }
  ctx.restore();
}

function lighthouse(ctx, x, z, s) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(s, s);
  oval(ctx, .4, .3, 1.7, .55, '#a69c6e');
  polygon(ctx, [[-1.15, 0], [-.65, -3.3], [.65, -3.3], [1.15, 0]], '#fff2cd');
  rect(ctx, -.82, -1.7, 1.64, .64, '#c5664a');
  rect(ctx, -.85, -3.6, 1.70, .91, '#e6bd65');
  polygon(ctx, [[-1.25, -3.58], [0, -4.62], [1.25, -3.58]], '#a95846');
  ctx.restore();
}

function seaPaper(ctx) {
  rect(ctx, 0, 0, 260, 170, '#80bdb7');
  ctx.strokeStyle = '#a4d1be';
  ctx.lineWidth = .85;
  for (let row = 0; row < 13; row++) {
    ctx.beginPath();
    for (let x = (row * 17) % 31 - 5; x < 260; x += 31) {
      const y = 5 + row * 13 + (x % 3);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 3, y + 1.25, x + 6, y);
    }
    ctx.stroke();
  }
}

function coastalLand(ctx, outline, sand, grass) {
  ctx.beginPath();
  outline(ctx);
  ctx.closePath();
  ctx.strokeStyle = '#b5d8ba';
  ctx.lineWidth = 4.4;
  ctx.stroke();
  ctx.strokeStyle = sand;
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.fillStyle = grass;
  ctx.fill();
}

function grandBay(ctx) {
  coastalLand(ctx, path => {
    path.moveTo(...ISLAND_OUTLINE[0]);
    for (const p of ISLAND_OUTLINE.slice(1)) path.lineTo(...p);
  }, '#e8d29e', '#d1d797');
  // Western ridge and the planted terraces follow the relief of CityGround.
  polygon(ctx, [[-51,-33],[-35,-36],[-21,-27],[-18,-10],[-22,8],[-35,15],[-50,8]], '#aabb80');
  for (const [x,z,r] of [[-36,-1,5.2],[-27,-7,6],[-40,-21,3],[-35,-28,3.2]]) {
    polygon(ctx, [[x-r,z+2],[x-.2*r,z-r],[x+r,z+2],[x+.12*r,z+3]], '#79a175');
    polygon(ctx, [[x-.2*r,z-r],[x+r,z+2],[x+.12*r,z+3]], '#65936c');
  }
  for (const [x,z,w,d] of [[-20,-20,7,4],[-41,-29,6,3],[-9,-28,5.5,3.5],[-32,10,5.5,3]]) {
    terrace(ctx, x, z, w, d, -.16);
  }
  polygon(ctx, [[-4,-22],[19,-22],[23,-18],[23,3],[18,8],[0,8],[-4,2]], '#e8cda0');
  for (const [x,z] of [[8,-7],[14,-7],[8,-14],[14,-14],[2,-13],[17,0],[3,0]]) {
    roof(ctx, x,z,3.6,3, '#72a69a');
  }
  rect(ctx, 27,-31,23,7, '#e0bb8b');
  for (const x of [30,36,42,47]) roof(ctx, x,-28,4.2,2.8, '#c57c57');
  for (const [x,z] of [[-34,-7],[-22,4],[-10,7],[-23,-8],[-10,-17],[3,-26]]) {
    roof(ctx, x-1.9, z, 3.5, 2.8, '#b98061');
    roof(ctx, x+1.9, z-.4, 3, 2.5, '#90a880');
  }
  for (const x of [-24,-8,12,32]) {
    rect(ctx, x-1,36.5,2,12, '#ae8b63');
    rect(ctx, x-.7,36.5,.5,12, '#e4c38b');
  }
  lighthouse(ctx, 60,37,1.4);
}

function tideIsland(ctx) {
  coastalLand(ctx, traceTideIslandShore, '#efd9a8', '#d9cd96');
  oval(ctx, -8,-10,17,7.7, '#bfc68b', -.16);
  oval(ctx, -17,-5,11,4.9, '#b0bd82', -.43);
  oval(ctx, 18,-9,8.4,3.7, '#c4c989', .3);
  for (const [i,x] of [-8,-4.2,-.4,3.4,7.16,10.72].entries()) {
    roof(ctx, x,9.06-.016*x*x,3.65,2.8, i%3 ? '#77a392' : '#c67c56', -x*.031);
  }
  roof(ctx, -1,4.5,7.2,3.7, '#708f88');
  roof(ctx, 15.2,6,3.8,2.4, '#90a88e');
  roof(ctx, 2,-4,3.5,3, '#c17c5d');
  roof(ctx, 6,-4.5,3.4,2.8, '#92a58b');
  lighthouse(ctx, 1.4,.15,.94);
  // The eastern landing has a T-head with a launch moored on its outside.
  rect(ctx, 28,-3,13.1,2.05, '#b89269');
  rect(ctx, 39.6,-5.2,1.65,6.4, '#b89269');
  polygon(ctx, [[42.4,-4.7],[43.4,-2.7],[43.2,-.8],[41.6,-.8],[41.4,-2.7]], '#547f82');
  rect(ctx, 41.85,-2.85,1.1,1.35, '#f5d49f');
  // Landing fingers on the outer market walk.
  for (let i = 0; i < 8; i++) {
    const a = (i-2)*.158;
    ctx.save();
    ctx.translate(Math.sin(a)*32, Math.cos(a)*24.5);
    ctx.rotate(-a);
    rect(ctx, -2.6,-1.15,5.2,2.3,'#b38a62');
    if (i%2 === 0) rect(ctx, -.75,.9,1.5,3.1,'#bd9d70');
    ctx.restore();
  }
}

function crossroads(ctx) {
  oval(ctx, 0,0,22,22, '#c2ce93');
  oval(ctx, -3,-1,12,9, '#b1c588', -.25);
  for (const [x,z,w,d] of [[-26,7,3.1,6.5],[-25,-3,3.35,3.7],[-14,24,7,2.5],[-3,24,3.5,2]]) {
    terrace(ctx,x,z,w,d,0);
  }
  for (const [x,z] of [[-5,-3],[-5,2],[.2,-4]]) terrace(ctx,x,z,2.7,1.6,-.28);
  oval(ctx, 5,1,4.25,2.95, '#f1d39a', -.54);
  oval(ctx, 5,1,3.75,2.50, '#87b8a2', -.54);
  oval(ctx, 5.25,.9,2.75,1.66, '#6fa6a0', -.54);
  ctx.save();
  ctx.translate(3.4, 1.4);
  ctx.rotate(.46);
  rect(ctx, -.85, -2.2, 1.7, 4.4, '#c39870');
  for (const edge of [-.85, .70]) rect(ctx, edge, -2.2, .15, 4.4, '#5b8375');
  ctx.restore();
  for (const [x,z] of [[-23.8,18],[-19.8,20.1],[-7.5,24.5]]) roof(ctx, x, z, 3.5, 2.65, '#bc7c58');
  roof(ctx, 5,-7,4.3,2.0, '#c78e62');
  const x=-14.55, z=6.8;
  polygon(ctx, [[x-1.5,z+.8],[x-.83,z-2.6],[x+.8,z-2.6],[x+1.5,z+.8]], '#eac291');
  polygon(ctx, [[x-1.5,z-2.4],[x,z-3.7],[x+1.5,z-2.4]], '#b5714f');
  ctx.save();
  ctx.translate(x,z-1.6);
  ctx.rotate(.45);
  for (let blade=0; blade<4; blade++) {
    rect(ctx, -.18,-2.6,.44,2.6,'#977958');
    rect(ctx, -.15,-2.6,.82,1.85,'#ffefc9');
    ctx.rotate(Math.PI/2);
  }
  ctx.restore();
}

function cityLoop(ctx) {
  rect(ctx,-20.5,-20.5,41,41,'#ead9b8');
  rect(ctx,-13.4,-14.1,26.8,5.9,'#d8c5a2');
  for (const x of [-6,-2,3,7]) roof(ctx,x,-11,2.7,2.3,'#c38f6b');
  rect(ctx, 7.25,-7.5,4.25,6.7, '#cbb29a');
  for (const z of [-5.9, -2.9]) roof(ctx, 9.4, z, 2.7, 2.15, '#7f9c94', Math.PI / 2);
  oval(ctx, 0,0,5.1,4.1,'#b6c994');
  oval(ctx, 0,0,3.35,2.8,'#f0d7ae');
  oval(ctx, 0,0,2.85,2.25,'#8ebdb0');
  // The rail yard and its long platform are parallel, just behind the offices.
  rect(ctx,-12.5,6.4,25,6.15,'#c4b597');
  for (let x=-12; x<=12; x+=1.1) rect(ctx,x,7.1,.27,1.9,'#9a8671');
  for (const z of [7.5,8.5]) rect(ctx,-12,z,24,.15,'#837e70');
  for (const x of [-8,-3.6,.8,5.2]) roof(ctx,x,8,4.05,1.5,'#689793');
  roof(ctx,0,10.6,23.5,1.9,'#659289');
  for (const x of [-8,-2.5,3.1,9.1]) roof(ctx,x,4.62,4.4,2.85,'#bb9777');
}

function teaTown(ctx) {
  rect(ctx,-20.5,-20.5,41,41,'#ead8ac');
  for (const [x,z,s] of [[-5,2,.95],[5,-5,.8]]) {
    terrace(ctx,x+.5*s,z+4.9*s,3.8*s,1.95*s,0);
    roof(ctx,x-2.5*s,z,3.5*s,2.6*s,'#ad8367');
    roof(ctx,x+2.1*s,z,3.3*s,2.5*s,'#879e77');
  }
  rect(ctx,-12.8,7.65,25.6,4.8,'#e5c291');
  for (const [i,x] of [-10.15,-6.2,2.55,6.53,10.54].entries()) {
    roof(ctx,x,9.4,3.55,2.4,i%2 ? '#91a091' : '#c08161');
  }
  // Clock tower with a slated cap over the face facing the arcade.
  rect(ctx, -3.22,4.75,2.58,3.25,'#d69d72');
  polygon(ctx, [[-3.76,5.35],[-1.93,3.92],[-.10,5.35]], '#678e83');
  oval(ctx, -1.93,6.1,.53,.53,'#fff0c8');
  oval(ctx,-1.93,10.6,1.65,1.65,'#cfab76');
  oval(ctx,-1.93,10.6,1.08,1.08,'#85b4a0');
  // The irrigation channel bends around the outside of the east market gates.
  ctx.beginPath();
  ctx.moveTo(-17.5,27.2);
  ctx.lineTo(21,27.2); ctx.quadraticCurveTo(27.5,27.2,27.5,20.5);
  ctx.lineTo(27.5,8);
  ctx.lineWidth=4; ctx.strokeStyle='#c3ac83'; ctx.stroke();
  ctx.lineWidth=3.25; ctx.strokeStyle='#91bba3'; ctx.stroke();
  for (const x of [-11, -2, 8, 17]) rect(ctx, x-.7, 24.9, 1.4, 4.6, '#a78366');
  roof(ctx, 27.5, 13.4, 4.1, 1.6, '#698f80');
}

const TERRAIN_PAINTERS = {
  'grand-bay': grandBay,
  'island-fork': tideIsland,
  'fortune-crossroads': crossroads,
  'city-loop': cityLoop,
  'taiwan-loop': teaTown
};

export function paintMapTerrain(ctx, map, project) {
  ctx.save();
  if (map.id === 'grand-bay' || map.id === 'island-fork') seaPaper(ctx);
  else rect(ctx, 0, 0, 260, 170, map.id === 'city-loop' ? '#cfbfab' : '#d3d2a0');
  const origin = project({ x: 0, z: 0 });
  const unit = project({ x: 1, z: 1 });
  ctx.translate(origin.x, origin.y);
  ctx.scale(unit.x - origin.x, unit.y - origin.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  TERRAIN_PAINTERS[map.id]?.(ctx);
  ctx.restore();
}
