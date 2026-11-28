// Original low-poly shoreline, outside the existing roads, lots and service yards.
// Coordinates are world X/Z; the 3D board and its printed map share this boundary.
const COAST_CORNERS = [
 [-65,-28],[-64,-39],[-59,-45],[-46,-46],[-35,-49],[-22,-47],[-5,-48],
 [9,-46],[24,-48],[40,-47],[55,-47],[64,-42],[66,-28],[63,-10],
 [66,3],[64,17],[63,29],[65,36],[60,39],[50,37],[38,37],[27,38],
 [14,37],[2,38],[-10,37],[-25,38],[-40,37],[-53,38],[-62,34],
 [-65,26],[-63,14],[-66,1],[-64,-11]
];
// A short chamfer at each corner removes sharp tips without changing the road layout.
// Limit cuts to 20% of each neighboring edge so short coves keep their shape.
export const ISLAND_OUTLINE = COAST_CORNERS.flatMap((point,index) =>
 [-1,1].map(direction => {
  const neighbor=COAST_CORNERS[(index+direction+COAST_CORNERS.length)%COAST_CORNERS.length];
  const dx=neighbor[0]-point[0],dz=neighbor[1]-point[1];
  const ratio=Math.min(.2,1.6/Math.hypot(dx,dz));
  return [point[0]+dx*ratio,point[1]+dz*ratio];
 })
);

// World X/Z coordinates used by both the 3D reef island and the map legend.
export function traceTideIslandShore(path) {
  path.moveTo(-35,-7);
  path.bezierCurveTo(-39,-18,-25,-24,-17,-24);
  path.bezierCurveTo(-7,-23,-2,-33,11,-29);
  path.bezierCurveTo(21,-26,35,-21,36,-11);
  path.bezierCurveTo(35,-3,42,4,37,12);
  path.bezierCurveTo(34,16,28,14,23,17.2);
  path.bezierCurveTo(14,23.5,3,25.7,-7,24.3);
  path.bezierCurveTo(-17,29,-27,22,-30,15);
  path.bezierCurveTo(-34,9,-39,1,-35,-7);
}
