import { describe, expect, it } from 'vitest';
import { GameState } from '../src/game/GameState.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { MAP_DEFINITIONS } from '../src/game/MapData.js';
import { getCompanyVisitQuote } from '../src/game/CompanyRules.js';
import { getBankTransferPreview } from '../src/game/BankRules.js';
import { getRouteChoicePlans } from '../src/game/RouteDecisionRules.js';

function setup(mapId) {
  const state = new GameState({ seed: 441 });
  state.setupGame([0, 1, 2].map(profileIndex => ({ profileIndex, name: String(profileIndex) })), 20000, { mapId });
  return { state, engine: new GameEngine(state), player: state.getCurrentPlayer() };
}

function land(engine, tile) {
  const player = engine.state.getCurrentPlayer();
  engine.execute({ type: 'TELEPORT_PLAYER', playerId: player.id, payload: { tileId: tile.id } });
  return () => engine.execute({ type: 'RESOLVE_LANDING', playerId: player.id, payload: { tileId: tile.id } });
}

describe('公司地图业务', () => {
  it.each([
    ['AURORA_RETAIL', '百货寄存', () => 260],
    ['SKY_TRANSIT', '枢纽通行', () => 630],
    ['HARBOR_INSURANCE', '地契保费', landPrice => 300 + landPrice * 0.01],
    ['NOVA_BUILD', '工程巡检', () => 570],
    ['CLOUD_COMPUTE', '云账结算', () => 470],
    ['SUMMIT_MATERIAL', '行程供能', () => 350]
  ])('%s uses the actual company tile, inventory, portfolio and vehicle', (id, service, subtotal) => {
    const map = MAP_DEFINITIONS.find(map => map.tiles.some(tile => tile.companyId === id));
    const { state, engine, player } = setup(map.id);
    const company = state.companyManager.get(id);
    const tile = map.tiles.find(tile => tile.companyId === id);
    const lot = map.tiles.find(tile => tile.type === 'PROPERTY');
    state.propertyManager.buyProperty(lot.id, player.id);
    state.propertyManager.getProperty(lot.id).level = 2;
    player.items = ['MOTOR', 'BARRIER'];
    player.vehicle = 'CAR';
    player.loan = 4000;
    state.calendar.priceIndex = 1.35;
    const resolve = land(engine, tile);
    player.tripSteps = 5;
    const fee = Math.round(subtotal(lot.price) * 1.35);
    const before = { cash: player.cash, treasury: company.treasury };
    expect(getCompanyVisitQuote(state, company, player)).toMatchObject({ fee, service, exempt: false });
    expect(resolve()).toMatchObject({ success: true, type: 'COMPANY_VISIT', companyId: id, service, fee });
    expect(resolve().type).toBe('NO_ACTION');
    expect(player.cash).toBe(before.cash - fee);
    expect(company).toMatchObject({ periodRevenue: fee, treasury: before.treasury + fee });
  });

  it('forecasts energy for the whole route and exempts only the visiting company chairman', () => {
    const { state, player } = setup('grand-bay');
    const company = state.companyManager.get('SUMMIT_MATERIAL');
    player.vehicle = 'MOTOR';
    player.tripSteps = 2;
    const plans = getRouteChoicePlans(state, player, [99], 1);
    expect(plans[0].outcome).toContain('$105');
    company.chairmanId = player.id;
    expect(getCompanyVisitQuote(state, company, player).fee).toBe(0);
    expect(getCompanyVisitQuote(state, state.companyManager.get('CLOUD_COMPUTE'), player).fee).toBe(390);
    state.calendar.day = 5;
    expect(getCompanyVisitQuote(state, state.companyManager.get('CLOUD_COMPUTE'), player).fee).toBe(0);
  });
});

describe('云账董事长融资', () => {
  it('applies the same live backing to previews and commands, including after loading a V11 record', () => {
    const { state } = setup('grand-bay');
    const [player, depositor, eliminated] = state.players;
    player.stocks.TECH = { shares: 10, avgPrice: 100 };
    state.companyManager.updateChairmen(state.players);
    player.loan = 200;
    player.deposit = 7000;
    depositor.deposit = 1400;
    eliminated.deposit = 9000;
    eliminated.isBankrupt = true;
    const old = state.createSnapshot();
    old.companies.forEach(company => { delete company.kind; });
    const restored = new GameState();
    restored.restoreSnapshot(old);
    const engine = new GameEngine(restored);
    const borrower = restored.getCurrentPlayer();
    const bank = restored.mapDefinition.tiles.find(tile => tile.type === 'BANK');
    land(engine, bank);
    const borrow = (amount, extra = {}) => engine.execute({ type: 'BANK_TRANSFER', playerId: borrower.id,
      payload: { tileId: bank.id, direction: 'LOAN', amount, ...extra } });
    expect(getBankTransferPreview(restored, borrower, 'LOAN', 1200)).toMatchObject({ backing: 1400, loanAvailable: 1200, enabled: true });
    expect(borrow(1201, { passing: true }).success).toBe(false);
    expect(borrow(1200).loan).toBe(1400);
    restored.players[1].deposit = 0;
    expect(borrow(1).success).toBe(false);
    expect(borrow(400, { direction: 'REPAY_LOAN' })).toMatchObject({ success: true, loan: 1000 });
    restored.players[1].deposit = 9000;
    borrower.currentTile = 0;
    expect(borrow(1, { passing: true }).success).toBe(false);
    expect(borrow(1, { tileId: 0 }).success).toBe(false);
  });

  it('keeps borrowing available at a genuine passed counter and expires that visit at day end', () => {
    const { state, engine, player } = setup('city-loop');
    player.currentTile = 23;
    state.phase = 'ROLLING';
    engine.execute({ type: 'BEGIN_MOVE', payload: { steps: 2 } });
    engine.execute({ type: 'ADVANCE_MOVE' });
    engine.execute({ type: 'ADVANCE_MOVE' });
    expect(player.currentTile).toBe(25);
    const transfer = direction => engine.execute({ type: 'BANK_TRANSFER', payload: { tileId: 24, amount: 10, direction, passing: true } });
    expect(transfer('DEPOSIT').success).toBe(true);
    expect(transfer('LOAN').success).toBe(true);
    state.companyManager.get('CLOUD_COMPUTE').chairmanId = player.id;
    state.players.slice(1).forEach(other => { other.deposit = 0; });
    expect(transfer('LOAN').reason).toContain('存款不足以覆盖');
    state.calendar.day++;
    expect(transfer('DEPOSIT').success).toBe(false);
  });
});
