import { BUILDINGS } from './ContentRegistry.js';

const RESIDENTIAL_CONSTRUCTION = [1, 1.2, 1.45, 1.75, 2.1, 2.5];
const UPPER_RENTS = [1.75, 2.35, 3.1, 4];
export const MAX_PROPERTY_LEVEL = RESIDENTIAL_CONSTRUCTION.length;

export function vehicleDiceCount(vehicle) {
  if (vehicle === 'CAR' || vehicle === 'ENGINEER') return 3;
  return vehicle === 'MOTOR' ? 2 : 1;
}

export function propertyLimit(type, _mapId = null) {
  if (type === 'CHAIN_STORE') return 5;
  return BUILDINGS.find(building => building.id === type)?.maxLevel ?? MAX_PROPERTY_LEVEL;
}

export function residentialRent(tile, level) {
  const rents = tile.tolls || [];
  if (level <= 2) return rents[level] ?? 0;
  return Math.round((rents[2] || 0) * UPPER_RENTS[level - 3]);
}

// targetLevel is the storey being built or sold. Valuations use uninflated construction costs.
export function constructionCost(tile, type, targetLevel) {
  const multiplier = type === 'RESIDENTIAL' || !type
    ? RESIDENTIAL_CONSTRUCTION[targetLevel - 1] ?? 0
    : BUILDINGS.find(building => building.id === type)?.buildMultiplier ?? 1;
  return Math.round((tile.buildCost || 0) * multiplier);
}

export function buildingValue(tile, type, level, recoveryRate = 1) {
  let total = 0;
  for (let floor = 1; floor <= level; floor++) total += Math.round(constructionCost(tile, type, floor) * recoveryRate);
  return total;
}
