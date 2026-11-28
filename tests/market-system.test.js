import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { chooseAIMarketAction, expireMarketOffers, getMarketAsset } from '../src/game/MarketRules.js';

function setup() {
  const state = new GameState({ seed: 8102 });
  state.setupGame([0, 1].map((profileIndex, index) => ({ profileIndex, name: `交易玩家 ${index + 1}`,
    isAI: index === 1, aiDifficulty: 'HARD', aiStrategy: index ? 'CARD' : 'PROPERTY' })), 30000, { mapId: 'city-loop' });
  return { state, engine: new GameEngine(state), seller: state.players[0], buyer: state.players[1] };
}

describe('player asset market', () => {
  it('values upgraded properties and rejects mortgages, duplicate listings, and extreme prices', () => {
    const { state, engine, seller } = setup();
    state.propertyManager.buyProperty(1, seller.id);
    state.propertyManager.upgradeProperty(1);
    const asset = getMarketAsset(state, 'PROPERTY', 1);
    expect(asset.referenceValue).toBeGreaterThan(state.getTile(1).price);
    expect(engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price: asset.referenceValue * 3 }).success).toBe(false);
    const listed = engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price: asset.referenceValue });
    expect(listed).toMatchObject({ success: true, offer: { referenceValue: asset.referenceValue, expiresRound: 6 } });
    expect(engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price: asset.referenceValue }).reason).toBe('该资产已经挂牌');
    engine.cancelMarketOffer(seller, listed.offer.id);
    state.propertyManager.getProperty(1).isMortgaged = true;
    expect(engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price: asset.referenceValue }).reason).toBe('抵押中的地产不能挂牌');
  });

  it('keeps cards and tools out of the cash market, including stale offers', () => {
    const { state, engine, seller, buyer } = setup();
    seller.cards = ['REMOTE_DICE'];
    seller.items = ['MOTOR'];
    const balances = [buyer.cash, seller.cash];
    for (const [kind, contentId] of [['CARD', 'REMOTE_DICE'], ['ITEM', 'MOTOR']]) {
      const payload = { kind, contentId, price: 400 };
      expect(engine.execute({ type: 'CREATE_MARKET_OFFER', playerId: seller.id, payload }).success).toBe(false);
      state.marketOffers.push({ id: 'stale', sellerId: seller.id, ...payload });
      expect(engine.acceptMarketOffer(buyer, 'stale').success).toBe(false);
    }
    expect([buyer.cash, seller.cash]).toEqual(balances);
    expect(seller).toMatchObject({ cards: ['REMOTE_DICE'], items: ['MOTOR'] });
  });

  it('settles land ownership and cash together and records the sale', () => {
    const { state, engine, seller, buyer } = setup();
    state.propertyManager.buyProperty(1, seller.id);
    const price = getMarketAsset(state, 'PROPERTY', 1).referenceValue;
    const { offer } = engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price });
    const balances = [buyer.cash, seller.cash];
    expect(engine.acceptMarketOffer(buyer, offer.id)).toMatchObject({ success: true, price });
    expect(state.propertyManager.getProperty(1).owner).toBe(buyer.id);
    expect([buyer.cash, seller.cash]).toEqual([balances[0] - price, balances[1] + price]);
    expect(state.marketHistory.at(-1)).toMatchObject({ type: 'SOLD', buyerId: buyer.id });
  });

  it('expires stale offers and lets AI buy a discounted relevant asset while preserving reserve', () => {
    const { state, engine, seller, buyer } = setup();
    state.propertyManager.buyProperty(1, seller.id);
    const reference = getMarketAsset(state, 'PROPERTY', 1).referenceValue;
    const offer = engine.createMarketOffer(seller, { kind: 'PROPERTY', contentId: 1, price: Math.round(reference * 0.75) });
    expect(chooseAIMarketAction(buyer, state)).toEqual({ type: 'BUY', offerId: offer.offer.id });
    buyer.cash = 1900;
    expect(chooseAIMarketAction(buyer, state)).toBeNull();
    state.round = offer.offer.expiresRound + 1;
    expect(expireMarketOffers(state)).toHaveLength(1);
    expect(state.marketOffers).toHaveLength(0);
    expect(state.marketHistory.at(-1)).toMatchObject({ type: 'EXPIRED' });
  });

  it.each([7, 11])('retires old inventory listings and retains land in V%s saves', version => {
    const { state, seller } = setup();
    seller.cards = ['REMOTE_DICE'];
    state.propertyManager.buyProperty(1, seller.id);
    const legacy = state.createSnapshot();
    legacy.version = version;
    delete legacy.marketHistory;
    legacy.marketOffers = [{ id: 'OLD', sellerId: seller.id, kind: 'CARD', contentId: 'REMOTE_DICE', price: 500 },
      { id: 'LOT', sellerId: seller.id, kind: 'PROPERTY', contentId: 1, price: 700 }];
    const restored = new GameState({ seed: 1 });
    restored.restoreSnapshot(legacy);
    expect(restored.players[seller.id].cards).toEqual(['REMOTE_DICE']);
    expect(restored.createSnapshot()).toMatchObject({ version: 11, marketOffers: [{ id: 'LOT', createdRound: 1, expiresRound: 6 }], marketHistory: [] });
  });
});
