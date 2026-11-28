import { BOARD_TILES, TileType, isPropertyTile } from './BoardData.js';
import { residentialRent, propertyLimit } from './GameRules.js';
import { commercialFacilityFee } from './CommercialFacilityRules.js';
import { BUILDINGS } from './ContentRegistry.js';

export class PropertyManager {
  constructor() {
    this.properties = new Map();
    this.tiles = new Map();
    this.init();
  }

  init(tiles = BOARD_TILES, mapId = null) {
    this.mapId = mapId;
    this.properties.clear();
    this.tiles = new Map();
    tiles.forEach((tile, index) => {
      const tileId = tile.id !== undefined ? tile.id : index;
      this.tiles.set(tileId, tile);
      this.properties.set(tileId, {
        owner: null,
        level: 0,
        hasObstacle: false,
        hasMine: false,
        isMortgaged: false,
        mortgageValue: 0,
        buildingType: tile.type === TileType.BIG_PROPERTY ? null : 'RESIDENTIAL'
      });
    });
    const housing = [...this.tiles.entries()].filter(([, tile]) => tile.type === TileType.PROPERTY);
    this.streetLots = new Map(housing.map(([id, tile]) => {
      const matches = housing.filter(([, other]) =>
        (tile.group && other.group === tile.group) || (tile.name && other.name === tile.name));
      return [id, matches.map(([otherId]) => otherId)];
    }));
  }

  streetChain(tileId, owner = this.getProperty(tileId)?.owner, landing = this.getProperty(tileId)) {
    const lots = new Set([tileId]);
    if (owner == null || !landing || landing.level <= 0 || landing.isMortgaged || landing.buildingType !== 'RESIDENTIAL') return lots;
    for (const id of this.streetLots.get(tileId) || []) {
      const lot = this.getProperty(id);
      if (lot?.owner === owner && lot.level > 0 && !lot.isMortgaged && lot.buildingType === 'RESIDENTIAL') lots.add(id);
    }
    return lots;
  }

  getProperty(tileIndex) {
    return this.properties.get(tileIndex);
  }

  buyProperty(tileIndex, playerIndex, buildingType = null) {
    const prop = this.properties.get(tileIndex);
    if (!prop) return false;
    prop.owner = playerIndex;
    prop.level = 0;
    prop.isMortgaged = false;
    prop.mortgageValue = 0;
    const tile = this.tiles.get(tileIndex);
    prop.buildingType = tile?.type === TileType.BIG_PROPERTY
      ? (buildingType || 'MALL')
      : (buildingType || prop.buildingType || 'RESIDENTIAL');
    return true;
  }

  setBuildingType(tileIndex, buildingType) {
    const prop = this.properties.get(tileIndex);
    const tile = this.tiles.get(tileIndex);
    if (!prop || prop.owner === null || !tile) return false;
    const allowed = tile.type === TileType.BIG_PROPERTY
      ? BUILDINGS.map(building => building.id)
      : ['RESIDENTIAL', 'CHAIN_STORE'];
    if (!allowed.includes(buildingType)) return false;
    prop.buildingType = buildingType;
    prop.level = Math.min(prop.level, propertyLimit(buildingType));
    return true;
  }

  upgradeProperty(tileIndex) {
    const prop = this.properties.get(tileIndex);
    const maxLevel = propertyLimit(prop?.buildingType, this.mapId);
    if (!prop || prop.level >= maxLevel) return false;
    prop.level += 1;
    return true;
  }

  demolishProperty(tileIndex) {
    const prop = this.properties.get(tileIndex);
    if (!prop || prop.level <= 0) return false;
    prop.level -= 1;
    return true;
  }

  // 检查玩家是否垄断了同一颜色组的所有地产
  checkGroupMonopoly(playerIndex, groupName) {
    if (!groupName) return false;
    const groupTiles = [...this.tiles.values()].filter(t => t.type === TileType.PROPERTY && t.group === groupName);
    if (!groupTiles.length) return false;
    return groupTiles.every(t => {
      const prop = this.properties.get(t.id);
      return prop && prop.owner === playerIndex;
    });
  }

  calculateToll(tileId, newsEffect = null, priceIndex = 1, visitor = null, previewLevel = null) {
    const property = this.getProperty(tileId);
    if (!property) return 0;
    return this.quoteToll(tileId, previewLevel === null ? property : { ...property, level: previewLevel }, newsEffect, priceIndex, visitor);
  }

  quoteToll(tileId, landing, newsEffect = null, priceIndex = 1, visitor = null) {
    if (!isPropertyTile(this.tiles.get(tileId)) || landing.owner == null || landing.isMortgaged) return 0;
    let total = 0;
    for (const id of this.streetChain(tileId, landing.owner, landing)) {
      const lot = id === tileId ? landing : this.getProperty(id);
      const tile = this.tiles.get(id);
      let fee;
      if (lot.buildingType === 'RESIDENTIAL') {
        fee = residentialRent(tile, lot.level);
      } else if (lot.buildingType === 'CHAIN_STORE') {
        // Existing original store network has a separate schedule.
        const otherStores = [...this.properties.entries()].filter(([otherId, other]) =>
          otherId !== id && other.owner === lot.owner && other.buildingType === 'CHAIN_STORE').length;
        fee = (tile.tolls[lot.level] ?? Math.round(tile.tolls[4] * 1.5)) * (1 + otherStores * 0.25);
      } else {
        fee = commercialFacilityFee(tile, lot, visitor);
      }
      const nearbyPark = [...this.properties.entries()].some(([parkId, park]) => park.owner === lot.owner
        && !park.isMortgaged && park.buildingType === 'PARK' && Math.abs(parkId - id) <= 2);
      total += nearbyPark ? fee * 1.2 : fee;
    }
    const newsMultiplier = (newsEffect?.id ?? newsEffect) === 'DOUBLE_RENT' ? 2 : 1;
    return Math.floor(total * newsMultiplier * priceIndex);
  }
}
