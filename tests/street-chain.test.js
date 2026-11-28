import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { PropertyManager } from '../src/game/PropertyManager.js';
import { constructionCost, residentialRent } from '../src/game/GameRules.js';

describe('original residential rent and construction', () => {
  it('adds each eligible home at its own level across the district, then applies news and prices once', () => {
    const state = new GameState();
    state.setMap('grand-bay');
    const manager = state.propertyManager;
    for (const id of [1, 3, 6, 8, 11]) manager.buyProperty(id, 0);
    Object.assign(manager.getProperty(1), { level: 1 });
    Object.assign(manager.getProperty(6), { level: 2 });
    Object.assign(manager.getProperty(8), { level: 1, owner: 1 });
    Object.assign(manager.getProperty(11), { level: 2 });
    const sum = state.getTile(1).tolls[1] + state.getTile(6).tolls[2];
    expect([...manager.streetChain(1)]).toEqual([1, 6]);
    expect(manager.calculateToll(1)).toBe(sum);
    expect(manager.calculateToll(6, 'DOUBLE_RENT', 1.25)).toBe(Math.floor(sum * 2 * 1.25));
    expect(manager.calculateToll(3)).toBe(state.getTile(3).tolls[0]);
    manager.getProperty(6).isMortgaged = true;
    expect(manager.calculateToll(6)).toBe(0);
    expect(manager.calculateToll(1)).toBe(state.getTile(1).tolls[1]);
    manager.getProperty(6).isMortgaged = false;
    manager.setBuildingType(6, 'CHAIN_STORE');
    expect(manager.calculateToll(1)).toBe(state.getTile(1).tolls[1]);
  });

  it('also joins same-name homes across group boundaries and excludes commercial lots', () => {
    const manager = new PropertyManager();
    const tile = { type: 'PROPERTY', name: '晨帆里', tolls: [100, 290, 610] };
    manager.init([{ ...tile, id: 10, group: 'EAST' }, { ...tile, id: 42, group: 'WEST' },
      { ...tile, id: 100, group: 'EAST', type: 'BIG_PROPERTY' }]);
    for (const id of [10, 42, 100]) {
      manager.buyProperty(id, 0);
      manager.upgradeProperty(id);
    }
    expect(manager.calculateToll(10)).toBe(580);
  });

  it('quotes the six construction costs and seven rents from the lot’s original price band', () => {
    const state = new GameState();
    state.setMap('city-loop');
    const lot = state.getTile(1);
    expect([1, 2, 3, 4, 5, 6].map(level => constructionCost(lot, 'RESIDENTIAL', level)))
      .toEqual([600, 720, 870, 1050, 1260, 1500]);
    expect([0, 1, 2, 3, 4, 5, 6].map(level => residentialRent(lot, level)))
      .toEqual([150, 450, 1000, 1750, 2350, 3100, 4000]);
  });
});
