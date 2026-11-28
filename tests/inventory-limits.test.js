// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { GameState } from '../src/game/GameState.js';
import { AIPlayer } from '../src/game/AIPlayer.js';
import { ITEMS } from '../src/game/ContentRegistry.js';
import { getMagicPreview } from '../src/game/MagicRules.js';
import { chooseAIShopPurchase } from '../src/game/ShopRules.js';
import { ShopUI } from '../src/ui/ShopUI.js';

afterEach(() => document.body.replaceChildren());

function setup() {
  const state = new GameState({ seed: 417 });
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }], 20000);
  const player = state.players[0];
  player.cardPoints = 1000;
  player.cards = Array(8).fill('REMOTE_DICE');
  player.items = Array(8).fill('CAR');
  return { state, player, engine: new GameEngine(state) };
}

it('preserves V11 inventories with one full stack and space for a second kind', () => {
  const { state, player, engine } = setup();
  const buy = itemId => ({ type: 'BUY_ITEM', playerId: player.id, payload: { itemId } });
  const blocked = engine.execute(buy('CAR'));
  expect(blocked.success).toBe(false);
  expect(player.cardPoints).toBe(1000);
  expect(engine.execute(buy('MOTOR')).success).toBe(true);
  const restored = new GameState();
  restored.restoreSnapshot(state.createSnapshot());
  expect(restored.players[0]).toMatchObject({ items: [...Array(8).fill('CAR'), 'MOTOR'], cards: player.cards, cardPoints: player.cardPoints });
  expect(new GameEngine(restored).execute(buy('CAR')).success).toBe(false);
});

it('offers only entries with capacity in normal and visiting AI shops', () => {
  const { player, engine } = setup();
  expect(AIPlayer.decideItemPurchase(player, engine)).toBe('MOTOR');
  const offer = { cardIds: ['REMOTE_DICE'], itemIds: ['CAR', 'MOTOR'] };
  const choice = chooseAIShopPurchase(player, offer, card => card.cost, item => item.cost);
  expect(choice).toMatchObject({ kind: 'ITEM', contentId: 'MOTOR' });
});

it('fills only available kinds when granting random tools and reports a full reward pool', () => {
  const { state, player, engine } = setup();
  player.items = ITEMS.flatMap(item => Array(8).fill(item.id));
  player.items.splice(player.items.indexOf('MOTOR'), 1);
  const gift = { kind: 'ITEM', isGain: true };
  expect(engine.resolveChanceEffect(player, gift)).toMatchObject({ itemId: 'MOTOR', full: false });
  expect(engine.resolveChanceEffect(player, gift)).toMatchObject({ itemId: null, full: true });
  expect(getMagicPreview(state, player, 'SELF', 'GAIN_ITEM').enabled).toBe(false);
  player.items.splice(player.items.indexOf('TIME_MACHINE'), 1);
  expect(engine.resolveMagic(player, 'SELF', 'GAIN_ITEM').success).toBe(true);
  expect(player.items.filter(id => id === 'TIME_MACHINE')).toHaveLength(8);
  expect(engine.resolveChanceEffect(player, { kind: 'CARD', isGain: true })).toMatchObject({ full: true, cardId: null });
  expect(player.cards).toHaveLength(8);
});

it('shows separate hand and item counts and disables full entries in the shop', async () => {
  const html = readFileSync('index.html', 'utf8').match(/<body>([\s\S]*)<\/body>/)[1];
  document.body.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const { state, engine } = setup();
  const shop = new ShopUI(state, {}, null, null, engine);
  await shop.showShop();
  const card = document.querySelector('[data-entry-key="CARD:REMOTE_DICE"]');
  const car = document.querySelector('[data-entry-key="ITEM:CAR"]');
  const motor = document.querySelector('[data-entry-key="ITEM:MOTOR"]');
  expect(card.textContent).toContain('手牌 8/8');
  expect(car.textContent).toContain('同类道具 8/8');
  expect(motor.textContent).toContain('同类道具 0/8');
  expect(card.querySelector('.strategy-primary').disabled).toBe(true);
  expect(car.querySelector('.strategy-primary').disabled).toBe(true);
  expect(motor.querySelector('.strategy-primary').disabled).toBe(false);
});
