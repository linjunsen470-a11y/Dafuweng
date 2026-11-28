import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AnimationClip, AnimationMixer, Group, NumberKeyframeTrack, Vector3 } from 'three';
import { animatePawnStep, idlePawnFacing } from '../../src/engine/PawnStepMotion.js';
import { animateSkin } from '../../src/engine/SkinnedPawn.js';

const classes = new Set();
beforeEach(() => {
  classes.clear();
  vi.useFakeTimers({toFake: ['performance', 'setTimeout', 'clearTimeout']});
  vi.stubGlobal('document', {documentElement: {classList: {contains: name => classes.has(name)}}});
  vi.stubGlobal('requestAnimationFrame', callback => setTimeout(() => callback(performance.now()), 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function cityPawn() {
  const mesh = new Group(), model = new Group();
  model.cityRig = {arms: [], legs: [], torso: new Group()};
  mesh.add(model);
  return {mesh, model};
}

it('takes the short turn across ±π and holds the outgoing heading between tiles', async () => {
  const {mesh, model} = cityPawn();
  model.rotation.y = Math.PI - .15;
  const target = new Vector3(-.15, .2, -1);
  const move = animatePawnStep(mesh, target, 220);
  await vi.advanceTimersByTimeAsync(32);
  expect(model.rotation.y).toBeGreaterThan(Math.PI - .15);
  expect(model.rotation.y).toBeLessThan(Math.PI + .15);
  await vi.advanceTimersByTimeAsync(192);
  await move;
  const heading = Math.atan2(target.x, target.z);
  const end = performance.now();
  expect(idlePawnFacing(mesh, 0, end + 40, false)).toBeCloseTo(heading);
  expect(idlePawnFacing(mesh, 0, end + 150, false)).toBeCloseTo(heading / 2);
  expect(idlePawnFacing(mesh, 0, end + 240, false)).toBe(0);
  expect(mesh.userData.stepEnd).toBeUndefined();
});

it('finishes a suspended animation exactly once and settles at the new board height', async () => {
  const {mesh, model} = cityPawn(), target = new Vector3(2, 1, 0);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  const done = vi.fn();
  const move = animatePawnStep(mesh, target, 100).then(done);
  await vi.advanceTimersByTimeAsync(220);
  await move;
  expect(done).toHaveBeenCalledTimes(1);
  expect(mesh.position.toArray()).toEqual(target.toArray());
  expect(mesh.userData.isMoving).toBe(false);
  expect(mesh.userData.stepProgress).toBeUndefined();
  expect(model.position.y).toBe(0);
  expect(model.rotation.z).toBeCloseTo(0);
});

it('finishes immediately when AI skip is enabled mid-step and queues no follow-up turn', async () => {
  const {mesh, model} = cityPawn();
  const move = animatePawnStep(mesh, new Vector3(1, 0, 0), 220);
  await vi.advanceTimersByTimeAsync(32);
  classes.add('skip-ai-motion');
  await vi.advanceTimersByTimeAsync(16);
  await move;
  expect(mesh.position.x).toBe(1);
  expect(model.rotation.y).toBeCloseTo(Math.PI / 2);
  expect(mesh.userData.stepEnd).toBeUndefined();
  await animatePawnStep(mesh, new Vector3(2, 0, 1), 220);
  expect(mesh.position.toArray()).toEqual([2, 0, 1]);
  expect(vi.getTimerCount()).toBe(0);
});

it('samples the skinned feet by distance traveled even during fast turns', async () => {
  const actor = new Group();
  const clip = new AnimationClip('Walk', 1, [
    new NumberKeyframeTrack('.rotation[x]', [0, .25, .5, .75, 1], [0, .5, 0, -.5, 0])
  ]);
  const mixer = new AnimationMixer(actor), action = mixer.clipAction(clip);
  const pawn = {mesh: new Group(), skin: {mixer, actions: new Map([['Walk', action]]), last: 0}};
  pawn.mesh.userData.isMoving = true;
  for (const [phase, expected] of [[.25, .5], [.75, -.5]]) {
    pawn.mesh.userData.stepProgress = phase;
    await vi.advanceTimersByTimeAsync(65);
    animateSkin(pawn, false);
    expect(actor.rotation.x).toBeCloseTo(expected);
  }
  animateSkin(pawn, true);
  expect(actor.rotation.x).toBeCloseTo(0);
  mixer.stopAllAction();
});
