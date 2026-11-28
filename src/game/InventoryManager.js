// @ts-check

import { ITEMS } from './ContentRegistry.js';

/** @typedef {{ cards: string[], items?: string[], cardPoints: number }} InventoryPlayer */

export const CARD_CAPACITY = 8;
export const PER_ITEM_CAPACITY = 8;

/** @param {{items?: string[]}} player @param {string} itemId */
export function countItem(player, itemId) {
  return (player.items || []).filter(id => id === itemId).length;
}

/** @param {{items?: string[]}} player @param {typeof ITEMS} [pool] */
export function itemsWithSpace(player, pool = ITEMS) {
  return pool.filter(item => countItem(player, item.id) < PER_ITEM_CAPACITY);
}

/** @param {{cards: string[]}} player @param {string} cardId */
export function addCard(player, cardId) {
  if (player.cards.length >= CARD_CAPACITY) return false;
  player.cards.push(cardId);
  return true;
}

export class InventoryManager {
  /** @param {string} itemId */
  getDefinition(itemId) {
    return ITEMS.find(item => item.id === itemId) || null;
  }

  /** @param {InventoryPlayer} player @param {string} itemId */
  addItem(player, itemId) {
    if (!this.getDefinition(itemId)) return { success: false, reason: '未知道具' };
    player.items ||= [];
    if (countItem(player, itemId) >= PER_ITEM_CAPACITY) return { success: false, reason: '该道具已达持有上限' };
    player.items.push(itemId);
    return { success: true, itemId };
  }

  /** @param {InventoryPlayer} player @param {typeof ITEMS} pool @param {import('./SeededRandom.js').SeededRandom} rng */
  grantRandomItem(player, pool, rng) {
    const item = rng.pick(itemsWithSpace(player, pool));
    return item && this.addItem(player, item.id).success ? item.id : null;
  }

  /** @param {InventoryPlayer} player @param {string} itemId */
  removeItem(player, itemId) {
    const items = player.items || [];
    const index = items.indexOf(itemId);
    if (index < 0) return false;
    items.splice(index, 1);
    player.items = items;
    return true;
  }

  /** @param {InventoryPlayer} player @param {string} itemId */
  buy(player, itemId) {
    const item = this.getDefinition(itemId);
    if (!item || item.cost === null) return { success: false, reason: '该道具只能通过研究获得' };
    if (player.cardPoints < item.cost) return { success: false, reason: '点券不足' };
    const added = this.addItem(player, itemId);
    if (!added.success) return added;
    player.cardPoints -= item.cost;
    return { success: true, type: 'INVENTORY_CHANGED', itemId, cost: item.cost };
  }

  /** @param {InventoryPlayer} player @param {string} itemId */
  sell(player, itemId) {
    const item = this.getDefinition(itemId);
    if (!item || !this.removeItem(player, itemId)) return { success: false, reason: '没有该道具' };
    player.cardPoints += item.sellPrice;
    return { success: true, type: 'INVENTORY_CHANGED', itemId, revenue: item.sellPrice };
  }
}
