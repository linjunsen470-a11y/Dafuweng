import { expect, it } from 'vitest';
import { AIPlayer } from '../src/game/AIPlayer.js';
import { GameSimulator } from '../src/game/GameSimulator.js';

function firstRound(seed) {
  const sim = new GameSimulator({ seed, mapId: 'grand-bay', aiDifficulty: 'NORMAL' });
  const { state, engine } = sim;
  const rolls = [], stops = [], attacks = [];
  engine.subscribe(event => {
    if (event.type === 'DICE_ROLLED') rolls.push([event.playerId, ...event.dice]);
    if (event.type === 'OBSTACLE_CONSUMED' || event.hitEntityType === 'BARRIER') stops.push(event.playerId);
    if ((event.type === 'CARD_USED' && ['MISSILE', 'NUKES'].includes(event.cardId)) || (event.type === 'ITEM_USED' && event.itemId === 'MISSILE_ITEM')) attacks.push(event);
  });
  const human = state.players[0];
  human.isAI = false;
  const roll = engine.execute({ type: 'ROLL_DICE' });
  engine.execute({ type: 'BEGIN_MOVE', payload: { steps: roll.steps } });
  while (state.pendingMove) engine.execute({ type: 'ADVANCE_MOVE' });
  sim.resolveArrival(human);
  expect(engine.execute({ type: 'END_TURN' }).success).toBe(true);
  while (state.round === 1) {
    sim.playTurn();
    expect(engine.execute({ type: 'END_TURN' }).success).toBe(true);
  }
  return { rolls, stops, attacks };
}

it('rolls a fresh four-seat flagship opening without the two self-stops or the spawn bombardment', () => {
  const openings = Array.from({ length: 64 }, (_, i) => firstRound(i + 1));
  for (const opening of openings) {
    expect(opening.rolls.map(([id]) => id)).toEqual([0, 1, 2, 3]);
    expect(opening.stops).toEqual([]);
    expect(opening.attacks).toEqual([]);
  }
  for (const seat of [1, 2, 3]) {
    expect(new Set(openings.map(({ rolls }) => rolls[seat].slice(1).join('+'))).size).toBeGreaterThan(1);
  }
  expect(firstRound(1)).toEqual(openings[0]);
});

it.each([['OBSTACLE', 'MINE_ITEM'], ['MINE', 'BARRIER']])('aims %s and %s along a rival route outside the actor’s own reach', (cardId, itemId) => {
  const { state, engine } = new GameSimulator({ mapId: 'fortune-crossroads' });
  const [actor, rival, ...others] = state.players;
  actor.cards = [cardId];
  actor.items = [itemId];
  others.forEach(p => { p.isBankrupt = true; });
  const card = () => AIPlayer.decideCardUsage(actor, state, engine);
  const item = () => AIPlayer.decideItemUsage(actor, state, engine);
  expect(card()).toBeNull();
  expect(item()).toBeNull();
  rival.currentTile = 4;
  rival.direction = -1;
  const ownRoute = state.mapRuntime.getReachable(0, 6, [1]).map(node => node.id);
  const rivalRoute = state.mapRuntime.getReachable(4, 6, [-1]).map(node => node.id);
  for (const choice of [card(), item()]) {
    expect(rivalRoute).toContain(choice.targetId);
    expect(ownRoute).not.toContain(choice.targetId);
  }
});

it.each([['MISSILE', 'MISSILE_ITEM', 1], ['NUKES', 'NUCLEAR_MISSILE', 2]])('checks the actual %s blast radius and can hold fire', (cardId, itemId, radius) => {
  const { state, engine } = new GameSimulator({ mapId: 'fortune-crossroads', mode: 'TEAM' });
  const [actor, rival, teammate, other] = state.players;
  actor.cards = [cardId];
  actor.items = [itemId];
  other.isBankrupt = true;
  const choose = () => [AIPlayer.decideCardUsage(actor, state, engine), AIPlayer.decideItemUsage(actor, state, engine)];
  expect(choose()).toEqual([null, null]);
  teammate.currentTile = rival.currentTile = 14;
  expect(choose()).toEqual([null, null]);
  teammate.currentTile = 4;
  for (const target of choose()) {
    const area = engine.getAreaTiles(target.targetId, radius);
    expect(area).toContain(rival.currentTile);
    expect(area).not.toContain(teammate.currentTile);
    expect(area).not.toContain(actor.currentTile);
  }
  rival.hospitalTurns = 3;
  expect(choose()).toEqual([null, null]);
});

it('keeps a mine out of a same-turn vehicle upgrade and only reverses toward a clear route', () => {
  const { state, engine } = new GameSimulator({ mapId: 'city-loop' });
  const [actor, rival, ...others] = state.players;
  others.forEach(p => { p.isBankrupt = true; });
  rival.currentTile = 6;
  actor.cards = ['CAR_CARD'];
  actor.items = ['MINE_ITEM'];
  expect(AIPlayer.decideItemUsage(actor, state, engine)).toBeNull();
  actor.cards = ['TURN_AROUND'];
  state.propertyManager.getProperty(1).hasObstacle = true;
  const reverse = () => AIPlayer.decideCardUsage(actor, state, engine);
  expect(reverse()).toEqual({ cardId: 'TURN_AROUND', targetId: actor.id });
  state.propertyManager.getProperty(30).hasMine = true;
  expect(reverse()).toBeNull();
});
