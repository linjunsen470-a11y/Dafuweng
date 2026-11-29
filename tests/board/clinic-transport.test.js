import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ClinicTransport } from '../../src/engine/ClinicTransport.js';
import { GameState } from '../../src/game/GameState.js';
import { clinicRoute } from '../../src/game/HospitalRules.js';

let state, view, transport, pawns, frame, handBack, quiet;
beforeEach(() => {
  vi.useFakeTimers();
  quiet = false;
  vi.stubGlobal('matchMedia', () => ({ matches: quiet }));
  vi.stubGlobal('requestAnimationFrame', callback => { frame = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  state = new GameState({ seed: 1 });
  state.setupGame([0, 1].map(profileIndex => ({ profileIndex })));
  view = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), controls: { target: new THREE.Vector3() },
    followObject(object) { this.followedObject = object; },
    stopFollowing() { this.followedObject = null; }
  };
  const board = { tilePositions: state.mapDefinition.tiles.map(t => new THREE.Vector3(t.position.x, 0, t.position.z)), specialTileMeshes: new Map() };
  pawns = state.players.map(player => {
    const mesh = new THREE.Group(), characterMesh = new THREE.Group();
    mesh.add(characterMesh);
    view.scene.add(mesh);
    return { id: player.id, mesh, characterMesh, currentTile: player.currentTile };
  });
  handBack = vi.fn();
  transport = new ClinicTransport(view, board, { pawns, getPawnOffset: () => new THREE.Vector3() }, state, handBack);
});
afterEach(() => { transport.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function admit(id) {
  Object.assign(state.players[id], { currentTile: 3, hospitalTurns: 2 });
  transport.enqueue({ type: 'CLINIC_PICKUP', playerId: id, tileId: 3 });
}

it('boards the same figure, parks it at the clinic on timeout and returns it to the discharge tile only after care', async () => {
  const pawn = pawns[0], model = pawn.characterMesh;
  const patient = state.players[0];
  model.scale.setScalar(1.4);
  admit(0);
  await Promise.resolve();
  const van = view.scene.getObjectByName('clinic-pickup');
  expect(van.getObjectByName('clinic-passenger').visible).toBe(false);
  expect(model.parent).toBe(pawn.mesh);
  const siren = van.children.find(child => child.isSprite);
  const freed = [siren.geometry, siren.material].map(resource => vi.spyOn(resource, 'dispose'));
  frame(performance.now() + 1400);
  expect(van.userData.phase).toBe('drive');
  expect(model.parent).toBe(van.getObjectByName('clinic-passenger'));
  expect(pawn.mesh.visible).toBe(false);
  expect(pawn.mesh.children).not.toContain(model);
  const pickup = transport.pending;
  vi.advanceTimersByTime(10000); // no further render frames
  await pickup;
  expect(freed.map(spy => spy.mock.calls.length)).toEqual([1, 1]);
  expect(view.scene.getObjectByName('clinic-pickup')).toBeUndefined();
  expect(model.parent).toBe(pawn.mesh);
  expect(pawn.mesh.visible).toBe(true);
  expect(model.scale.x).toBeCloseTo(1.4);
  expect(state.getTile(pawn.currentTile).type).toBe('HOSPITAL');
  expect(patient.currentTile).toBe(3);
  expect(handBack).toHaveBeenCalledOnce();
  state.nextTurn();
  state.nextTurn(); // first missed turn
  transport.sync();
  expect(patient.hospitalTurns).toBe(1);
  expect(state.getTile(pawn.currentTile).type).toBe('HOSPITAL');
  state.nextTurn(); // second missed turn
  transport.sync();
  expect(patient.hospitalTurns).toBe(0);
  expect(pawn.currentTile).toBe(3);
});

it('cancels an active ride and queued patients on a match change', async () => {
  admit(0); admit(1);
  const pending = transport.pending;
  await Promise.resolve();
  frame(performance.now() + 1300);
  transport.clear();
  await pending;
  expect(handBack).not.toHaveBeenCalled();
  expect(view.scene.getObjectByName('clinic-pickup')).toBeUndefined();
  expect(pawns.every(p => p.mesh.visible && p.characterMesh.parent === p.mesh && !p.pickupPending)).toBe(true);
  expect(transport.pending).toBeNull();
});

it('quiet and restored stays agree on the clinic without queuing a van', () => {
  quiet = true;
  admit(1);
  const clinic = clinicRoute(state, 3).at(-1);
  expect(pawns[1].currentTile).toBe(clinic);
  const snapshot = state.createSnapshot();
  expect(snapshot.players[1].currentTile).toBe(3);
  state.restoreSnapshot(snapshot);
  pawns[1].currentTile = 3;
  transport.sync();
  expect(pawns[1].currentTile).toBe(clinic);
  expect(transport.pending).toBeNull();
  expect(view.scene.getObjectByName('clinic-pickup')).toBeUndefined();
});

it('finishes a ride once when AI fast-forward is enabled after boarding', async () => {
  let skipAI = false;
  vi.stubGlobal('document', { documentElement: { classList: { contains: name => name === 'skip-ai-motion' && skipAI } } });
  admit(1);
  const done = transport.pending;
  await Promise.resolve();
  frame(performance.now() + 1300);
  expect(pawns[1].inAmbulance).toBe(true);
  skipAI = true;
  frame(performance.now() + 1400);
  await done;
  vi.advanceTimersByTime(10000);
  expect(handBack).toHaveBeenCalledOnce();
  expect(state.getTile(pawns[1].currentTile).type).toBe('HOSPITAL');
  expect(pawns[1].mesh.visible).toBe(true);
});
