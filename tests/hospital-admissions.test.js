import { expect, it } from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { GameState } from '../src/game/GameState.js';

function setup(profiles = [0, 1, 2, 3]) {
  const state = new GameState({ seed: 17 });
  state.setupGame(profiles.map(profileIndex => ({ profileIndex })), 20000, { mapId: 'fortune-crossroads' });
  const engine = new GameEngine(state);
  return { state, engine, command: (type, payload) => engine.execute({ type, payload }) };
}

it('reports each admission at the time of injury and extends an existing stay without a second pickup', () => {
  const { state, command } = setup();
  const [actor, a, b, bystander] = state.players;
  a.currentTile = 6; b.currentTile = 3; bystander.currentTile = 17;
  actor.items.push('MISSILE_ITEM');
  actor.cards = ['NUKES'];
  const first = command('USE_ITEM', { itemId: 'MISSILE_ITEM', targetId: 3 }).events;
  expect(first).toContainEqual({ type: 'ITEM_USED', playerId: actor.id, itemId: 'MISSILE_ITEM', targetId: 3 });
  const pickups = first.filter(e => e.type === 'CLINIC_PICKUP');
  expect(pickups.map(e => e.playerId).sort()).toEqual([a.id, b.id]);
  for (const event of pickups) {
    expect(event).toMatchObject({ tileId: state.players[event.playerId].currentTile, duration: 3 });
    expect(event.cause).toContain(actor.name);
    expect(event.cause).toContain('飞弹');
  }
  const again = command('USE_CARD', { cardId: 'NUKES', targetId: 3 }).events;
  expect(again.some(e => e.type === 'CLINIC_PICKUP')).toBe(false);
  expect(again.filter(e => e.type === 'HOSPITAL_STAY_EXTENDED').map(e => [e.playerId, e.duration]).sort()).toEqual([[1, 5], [2, 5]]);
  expect([actor.hospitalTurns, bystander.hospitalTurns]).toEqual([0, 0]);
  expect(state.logHistory.some(entry => entry.msg.includes(actor.name + ' 的战术飞弹'))).toBe(true);
});

it('ends a self-hit pre-roll turn and refuses a purchase or second roll from the incident tile', () => {
  const { state, command } = setup();
  const actor = state.players[0];
  actor.currentTile = 1;
  actor.cards.push('MISSILE');
  expect(command('USE_CARD', { cardId: 'MISSILE', targetId: 1 }).success).toBe(true);
  expect(state.phase).toBe('LANDING_ACTION');
  expect(command('ROLL_DICE').success).toBe(false);
  expect(command('PURCHASE_PROPERTY', { tileId: 1 }).success).toBe(false);
  expect(command('END_TURN').success).toBe(true);
});

it.each([false, true])('assigns a mine pickup to the redirected patient and respects a dodge (%s)', dodge => {
  const { state, command } = setup([0, 10, 1]);
  const [walker, recipient] = state.players;
  recipient.currentTile = 12;
  walker.penaltyTransferTargetId = recipient.id;
  state.rng.next = () => dodge ? 0.1 : 0.9;
  command('USE_ITEM', { itemId: 'MINE_ITEM', targetId: 1 });
  command('ROLL_DICE');
  command('BEGIN_MOVE', { steps: 4 });
  const events = command('ADVANCE_MOVE').events;
  expect(events.find(e => e.type === 'MINE_EXPLODED')).toMatchObject({ playerId: recipient.id, avoided: dodge });
  const pickups = events.filter(e => e.type === 'CLINIC_PICKUP');
  expect(pickups).toHaveLength(dodge ? 0 : 1);
  if (!dodge) expect(pickups[0]).toMatchObject({ playerId: recipient.id, tileId: 12, cause: '道路地雷' });
  expect(walker.hospitalTurns).toBe(0);
  expect(recipient.hospitalTurns).toBe(dodge ? 0 : 3);
});

it('uses graph neighbours for a round-boundary bomb and records admission before a skipped seat ticks down', () => {
  const { state, command } = setup();
  const [patient, bystander] = state.players;
  patient.currentTile = 8; bystander.currentTile = 6;
  state.currentPlayerIndex = 3;
  state.phase = 'LANDING_ACTION';
  state.roadEntities.push({ id: 'timer', type: 'TIME_BOMB', tileId: 5, expiresRound: 2 });
  const end = command('END_TURN');
  expect(end.transition.skipped).toContainEqual({ playerId: patient.id, reason: 'HOSPITAL', remaining: 2 });
  expect(end.events.filter(e => e.type === 'CLINIC_PICKUP')).toEqual([
    { type: 'CLINIC_PICKUP', playerId: patient.id, tileId: 8, cause: '倒计时炸弹爆炸', duration: 3 }
  ]);
  expect(bystander.hospitalTurns).toBe(0);
  expect(state.mapRuntime.getAreaTiles(0, 1)).toContain(31);
});

it.each([['USE_CARD', 'cardId', 'REMOTE_DICE', 'CARD'], ['USE_ITEM', 'itemId', 'REMOTE_DICE_ITEM', 'ITEM']])(
  'keeps the selected face and movement limit separate for %s', (type, key, id, source) => {
    const { state, command } = setup();
    state.players[0].moveLimitThisTurn = 1;
    expect(command(type, { [key]: id, value: 6 }).followUp).toMatchObject({ source, dice: [6], steps: 1 });
  });

it('rejects a missing missile target and a mine outside the offered range without consuming either', () => {
  const { state, command } = setup();
  const actor = state.players[0];
  actor.items.push('MISSILE_ITEM');
  const before = [...actor.items];
  expect(command('USE_ITEM', { itemId: 'MISSILE_ITEM' }).success).toBe(false);
  expect(command('PLACE_ROAD_ENTITY', { entityType: 'MINE', tileId: 16 }).success).toBe(false);
  expect(actor.items).toEqual(before);
  expect(state.players.map(p => p.hospitalTurns)).toEqual([0, 0, 0, 0]);
  expect(state.roadEntities).toEqual([]);
});

it('finishes an interrupted V11 self-hit and starts a subsequent match with a clean log', () => {
  const { state, engine, command } = setup();
  const saved = state.createSnapshot();
  saved.players[0].hospitalTurns = 2;
  saved.players[0].currentTile = 4;
  engine.restore(saved);
  expect(state.phase).toBe('LANDING_ACTION');
  expect(command('END_TURN').success).toBe(true);
  expect(state.players[0].currentTile).toBe(4);
  state.addLog('上一局的送医记录');
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }]);
  expect(state.players.every(p => !p.hospitalTurns)).toBe(true);
  expect(state.logHistory.some(entry => entry.msg === '上一局的送医记录')).toBe(false);
});
