import { buildingValue } from './GameRules.js';

export const MARKET_OFFER_LIMIT = 12;
export const MARKET_OFFER_DURATION = 5;
export const MARKET_HISTORY_LIMIT = 30;
export const MARKET_MIN_RATE = 0.4;
export const MARKET_MAX_RATE = 2;

export function getMarketAsset(state, kind, contentId) {
  if (kind !== 'PROPERTY') return null;
  const tileId = Number(contentId);
  const tile = state.getTile(tileId);
  const property = state.propertyManager.getProperty(tileId);
  if (!tile || !property) return null;
  return {
    kind, contentId: tileId, name: tile.name, icon: property.isMortgaged ? '🔒' : '🏠',
    description: `${property.level || 0} 级地产${property.isMortgaged ? ' · 已抵押' : ''}`,
    referenceValue: Math.max(1, Math.round((tile.price || 0) + buildingValue(tile, property.buildingType, property.level))),
    ownerId: property.owner, transferable: !property.isMortgaged
  };
}

export function normalizeMarketOffer(state, offer) {
  const asset = getMarketAsset(state, offer.kind, offer.contentId);
  const createdRound = Number.isFinite(offer.createdRound) ? offer.createdRound : state.round;
  return { ...offer, contentId: offer.kind === 'PROPERTY' ? Number(offer.contentId) : offer.contentId,
    price: Math.max(1, Math.floor(Number(offer.price) || 1)), createdRound,
    expiresRound: Number.isFinite(offer.expiresRound) ? offer.expiresRound : createdRound + MARKET_OFFER_DURATION,
    referenceValue: Math.max(1, Math.floor(Number(offer.referenceValue) || asset?.referenceValue || offer.price || 1)) };
}

export function getMarketOfferView(state, offer) {
  const normalized = normalizeMarketOffer(state, offer);
  return { ...normalized, asset: getMarketAsset(state, normalized.kind, normalized.contentId),
    seller: state.players[normalized.sellerId], rate: normalized.price / Math.max(1, normalized.referenceValue),
    roundsLeft: Math.max(0, normalized.expiresRound - state.round + 1) };
}

export function validateMarketOffer(state, offer) {
  const seller = state.players[offer.sellerId];
  const asset = getMarketAsset(state, offer.kind, offer.contentId);
  if (!seller || seller.isBankrupt || !asset || !asset.transferable || offer.expiresRound < state.round) return false;
  return asset.ownerId === seller.id;
}

export function recordMarketHistory(state, entry) {
  state.marketHistory ||= [];
  state.marketHistory = [...state.marketHistory, entry].slice(-MARKET_HISTORY_LIMIT);
}

export function expireMarketOffers(state) {
  const expired = [];
  state.marketOffers = (state.marketOffers || []).map(offer => normalizeMarketOffer(state, offer)).filter(offer => {
    const valid = validateMarketOffer(state, offer);
    if (!valid) expired.push(offer);
    return valid;
  });
  expired.forEach(offer => recordMarketHistory(state, { type: 'EXPIRED', offerId: offer.id, sellerId: offer.sellerId,
    kind: offer.kind, contentId: offer.contentId, price: offer.price, round: state.round }));
  return expired;
}

export function chooseAIMarketAction(player, state) {
  const reserve = { EASY: 4500, NORMAL: 3000, HARD: 1800 }[player.aiDifficulty] || 3000;
  const purchase = (state.marketOffers || []).map(offer => getMarketOfferView(state, offer))
    .filter(view => view.sellerId !== player.id && validateMarketOffer(state, view)
      && player.cash - view.price >= reserve)
    .map(view => ({ view, appeal: 1 - view.rate
      + (player.aiStrategy === 'PROPERTY' ? 0.18 : 0) }))
    .filter(entry => entry.appeal >= 0.08).sort((a, b) => b.appeal - a.appeal || a.view.price - b.view.price)[0];
  if (purchase) return { type: 'BUY', offerId: purchase.view.id };
  if (player.cash >= reserve || state.marketOffers.some(offer => offer.sellerId === player.id)) return null;
  const spareLot = [...state.propertyManager.properties.entries()].find(([, property]) =>
    property.owner === player.id && property.level === 0 && !property.isMortgaged);
  if (!spareLot) return null;
  const asset = getMarketAsset(state, 'PROPERTY', spareLot[0]);
  return { type: 'LIST', payload: { kind: 'PROPERTY', contentId: asset.contentId, price: Math.round(asset.referenceValue * 0.9) } };
}
