import {expect,it} from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { GameState } from '../src/game/GameState.js';
import {describePresentationEvent} from '../src/ui/PresentationUI.js';
it('explains barrier placement without claiming an opponent-only trap',()=>{
 const state={players:[],getTile:()=>({name:'蓝湾码头 1号'})};
 const cue=describePresentationEvent({type:'ROAD_ENTITY_CHANGED',entity:{type:'BARRIER',tileId:1}},state)[0];
 expect(cue).toMatchObject({title:'路障已设置',fullDetail:true});expect(cue.detail).toContain('自己也会触发');expect(cue.detail).toContain('蓝湾码头 1号');
 expect(describePresentationEvent({type:'ROAD_ENTITY_CHANGED',tileId:1,removed:true},state)).toEqual([]);
});

it('publishes the placed barrier while consuming exactly one inventory item', () => {
  const state = new GameState({ seed: 1 });
  state.setupGame([{ profileIndex: 0 }, { profileIndex: 1 }]);
  const player = state.players[0];
  player.items = ['BARRIER', 'BARRIER'];
  const engine = new GameEngine(state);
  const result = engine.execute({ type: 'USE_ITEM', payload: { itemId: 'BARRIER', targetId: 1 } });
  const [entity] = state.roadEntities;
  expect(entity).toMatchObject({ type: 'BARRIER', tileId: 1, ownerId: 0 });
  expect(result.events).toContainEqual({ type: 'ROAD_ENTITY_CHANGED', entity });
  expect(player.items).toEqual(['BARRIER']);
  expect(state.assetRevision).toBe(1);
});

it('names the player and street on both kinds of forced stop', () => {
  const state = { players: [{ id: 1, name: '顾田野' }], getTile: () => ({ name: '蓝湾码头' }) };
  for (const event of [{ type: 'OBSTACLE_CONSUMED' }, { type: 'ROAD_ENTITY_CHANGED', hitEntityType: 'BARRIER', removed: true }]) {
    const [cue] = describePresentationEvent({ ...event, tileId: 1, playerId: 1 }, state);
    expect(cue).toMatchObject({ title: '路障截停', detail: '顾田野 在蓝湾码头提前结束移动' });
  }
});
