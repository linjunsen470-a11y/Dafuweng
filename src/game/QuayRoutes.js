// Existing Grand Bay roads from the harbor bank to their first shared tile.
export const quayRoutes = {
  13: {name:'沿港置业街', color:'#c25a33', ids:[12,13,14,15,16,17,18,19,20,21,22,23,24]},
  84: {name:'金帆内街', color:'#008684', ids:[12,84,85,86,87,88,89,90,91,92,93,94,95,24]}
};

const routeColors = ['#ad482c', '#126e73', '#80528e', '#756123'];

export function routeChoiceColor(mapId, fromTileId, nextTileId, optionIndex) {
  const quay = mapId === 'grand-bay' && fromTileId === 12 && quayRoutes[nextTileId];
  return quay?.color || routeColors[optionIndex % routeColors.length];
}
