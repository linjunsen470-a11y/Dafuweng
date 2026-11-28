import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { calendarDate, isRestDay } from '../src/game/CalendarRules.js';

function setup(count = 2) {
  const state = new GameState({ seed: 8661 });
  state.setupGame(Array.from({ length: count }, (_, i) => ({ name: `投资人${i}`, profileIndex: 5, isAI: false })), 10000);
  state.eventManager.setRandomSource(() => 1);
  return { state, engine: new GameEngine(state) };
}
function command(engine, type, payload = {}) {
  return engine.execute({ type, playerId: engine.state.currentPlayerIndex, payload });
}
function end(engine) {
  engine.state.phase = 'LANDING_ACTION';
  return command(engine, 'END_TURN');
}

describe('main game settlement calendar', () => {
  it('finishes one day for each participating seat including missed turns, excluding former players', () => {
    const { state, engine } = setup(4);
    state.players[1].hospitalTurns = 1;
    state.players[2].isBankrupt = true;
    expect(end(engine)).toMatchObject({ success: true, transition: { skipped: [{ playerId: 1 }] } });
    expect(state.calendar.day).toBe(3);
    expect(state.currentPlayerIndex).toBe(3);
    expect(state.round).toBe(1);
    end(engine);
    expect(state.calendar.day).toBe(4);
    expect(state.round).toBe(2);
    expect(isRestDay(state)).toBe(false);
  });

  it('closes both counters every five days across month boundaries, resumes next morning and keeps rest-day closing quotes still', () => {
    const { state, engine } = setup();
    for (const day of [5, 10, 15]) {
      state.calendar.day = day;
      const player = state.getCurrentPlayer();
      player.deposit = 1000;
      const stock = state.stockMarket.stocks[0];
      player.stocks[stock.id] = { shares: 2, avgPrice: stock.price };
      const prices = structuredClone(state.stockMarket.stocks);
      for (const type of ['BUY_STOCK', 'SELL_STOCK']) {
        expect(command(engine, type, { stockId: stock.id, shares: 1 })).toMatchObject({ success: false, reason: '休息日股市休市' });
      }
      for (const direction of ['LOAN', 'DEPOSIT', 'WITHDRAW', 'REPAY_LOAN']) {
        expect(command(engine, 'BANK_TRANSFER', { passing: true, direction, amount: 1 })).toMatchObject({ success: false, reason: '休息日银行停业' });
      }
      for (const tile of state.mapDefinition.tiles.filter(t => ['BANK', 'STOCK'].includes(t.type))) {
        player.currentTile = tile.id;
        state.phase = 'LANDING_ACTION';
        expect(command(engine, 'RESOLVE_LANDING', { tileId: tile.id })).toMatchObject({ type: 'MARKET_CLOSED' });
      }
      end(engine);
      expect(isRestDay(state)).toBe(false);
      expect(state.stockMarket.stocks).toEqual(prices);
      expect(command(engine, 'BUY_STOCK', { stockId: stock.id, shares: 1 }).success).toBe(true);
    }
  });

  it('rotates rest days across all four seats over a month boundary', () => {
    const { state, engine } = setup(4);
    const closedSeats = [];
    for (let day = 1; day <= 20; day++) {
      if (isRestDay(state)) closedSeats.push(state.currentPlayerIndex);
      end(engine);
    }
    expect(closedSeats).toEqual([0, 1, 2, 3]);
  });

  it('keeps automatic debt settlement from selling stock on a rest day', () => {
    const { state, engine } = setup(3);
    state.calendar.day = 5;
    const player = state.players[0];
    player.cash = 0;
    player.stocks.TECH = { shares: 30, avgPrice: 100 };
    state.propertyManager.buyProperty(1, player.id);
    state.pendingDebt = { debtorId: player.id, creditorId: 1, amountDue: 50, source: 'RENT:2' };
    state.phase = 'DEBT_SETTLEMENT';
    expect(engine.getLegalActions(0).some(a => a.type === 'SELL_STOCK')).toBe(false);
    expect(command(engine, 'AUTO_SETTLE_DEBT')).toMatchObject({ success: true, type: 'DEBT_PAID' });
    expect(player.stocks.TECH.shares).toBe(30);
    expect(state.pendingDebt).toBeNull();
  });

  it('settles the dates once including after loading at the close, and migrates a V11 lacking the date', () => {
    const { state, engine } = setup();
    const player = state.players[0];
    player.deposit = 1000;
    player.stocks.TECH = { shares: 2, avgPrice: 100 };
    const company = state.companyManager.companies.find(c => c.stockId === 'TECH');
    state.companyManager.recordRevenue(company.id, 1000);
    state.lottery.tickets.push({ playerId: 0, number: 2 });
    for (let i = 0; i < 5; i++) end(engine);
    expect(state.lottery.tickets).toHaveLength(1);
    const snapshot = state.createSnapshot();
    const restored = new GameState();
    restored.restoreSnapshot(snapshot);
    restored.eventManager.setRandomSource(() => 1);
    const second = new GameEngine(restored);
    end(engine);
    end(second);
    expect(restored.lottery).toEqual(state.lottery);
    expect(state.players[0].deposit).toBe(1000);
    expect(state.economicCycle.lastReport.players.find(p => p.playerId === 0).dividend).toBeGreaterThan(0);
    expect(state.lottery.tickets).toHaveLength(0);
    for (let i = 0; i < 6; i++) end(second);
    expect(calendarDate(restored)).toEqual({ month: 2, date: 1 });
    expect(restored.players[0].deposit).toBe(1030);
    expect(restored.economicCycle.lastReport).toMatchObject({ date: 12, lottery: null, totals: { interest: 30, dividends: 0 } });
    delete snapshot.calendar;
    restored.restoreSnapshot(snapshot);
    expect(restored.calendar.day).toBe(6);
    expect(restored.lottery.tickets).toHaveLength(1);
  });

  it('prices the following day from average wealth, retaining each reached band', () => {
    const { state, engine } = setup();
    const player = state.players[0];
    const initial = state.calendar.openingWealth;
    const land = engine.getPropertyActionCost(player, 1);
    for (const [growth, index] of [[1.39, 1], [1.4, 1.15], [1.8, 1.35], [2.4, 1.6], [1, 1.6]]) {
      state.players.forEach(p => { p.cash = Math.round(initial * growth); });
      end(engine);
      expect(state.priceIndex).toBe(index);
      expect(engine.getPropertyActionCost(player, 1)).toBe(Math.round(land * index));
    }
    player.currentTile = 1;
    state.currentPlayerIndex = 0;
    state.phase = 'LANDING_ACTION';
    const before = player.cash;
    const quote = engine.getPropertyActionCost(player, 1);
    expect(command(engine, 'PURCHASE_PROPERTY', { tileId: 1 })).toMatchObject({ success: true, cost: quote });
    const buildQuote = engine.getPropertyActionCost(player, 1, 'UPGRADE');
    expect(command(engine, 'UPGRADE_PROPERTY', { tileId: 1 })).toMatchObject({ success: true, cost: buildQuote });
    expect(player.cash).toBe(before - quote - buildQuote);
    expect(state.propertyManager.calculateToll(1, null, state.priceIndex)).toBe(Math.floor(state.propertyManager.calculateToll(1) * 1.6));
  });
});
