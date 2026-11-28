import { MathUtils } from 'three';
import { poseCityCharacter } from './CityCharacters.js';
import { playEffect, quietMotion } from './EffectTimeline.js';

function turnTowards(from, to, fraction) {
  const difference = to - from;
  return from + Math.atan2(Math.sin(difference), Math.cos(difference)) * fraction;
}

// Hold the travel direction between consecutive tiles. When the pawn stops,
// give it a moment to turn back towards the player without delaying the turn.
export function idlePawnFacing(mesh, cameraFacing, now, quiet) {
  const rest = mesh.userData.stepEnd;
  if (!rest) return cameraFacing;
  const blend = MathUtils.smoothstep(now - rest.at, 60, 240);
  if (quiet || blend === 1) {
    delete mesh.userData.stepEnd;
    return cameraFacing;
  }
  return turnTowards(rest.heading, cameraFacing, blend);
}

export function animatePawnStep(mesh, target, duration, mediaQuery) {
  const model = mesh.children.find(child => child.cityRig);
  const start = mesh.position.clone();
  const startHeading = model?.rotation.y ?? 0;
  const dx = target.x - start.x, dz = target.z - start.z;
  const heading = dx || dz ? Math.atan2(dx, dz) : startHeading;
  const state = mesh.userData;
  const skip = () => globalThis.document?.documentElement.classList.contains('skip-ai-motion');
  delete state.stepEnd;
  const finish = () => {
    mesh.position.copy(target);
    state.isMoving = false;
    delete state.stepProgress;
    if (model) {
      model.rotation.y = heading;
      if (!model.userData.seatHeight) poseCityCharacter(model, 0, true);
      if (!quietMotion(mediaQuery)) state.stepEnd = { heading, at: performance.now() };
    } else {
      mesh.rotation.z = 0;
      mesh.scale.setScalar(1);
    }
  };

  if (duration <= 0 || skip()) {
    finish();
    return Promise.resolve();
  }
  state.isMoving = true;
  state.stepProgress = 0;
  return new Promise(resolve => {
    playEffect(duration, progress => {
      const quiet = quietMotion(mediaQuery);
      state.stepProgress = progress;
      mesh.position.lerpVectors(start, target, progress);
      if (model) {
        const turn = quiet ? 1 : MathUtils.smoothstep(progress, 0, .28);
        model.rotation.y = turnTowards(startHeading, heading, turn);
        if (!model.userData.seatHeight) poseCityCharacter(model, progress, quiet);
      } else if (!quiet) {
        const arc = Math.sin(progress * Math.PI);
        mesh.position.y += arc * 1.3;
        mesh.rotation.z = Math.sin(progress * Math.PI * 2) * .08;
        mesh.scale.set(1 + arc * .06, 1 - arc * .05, 1 + arc * .06);
      }
    }, () => { finish(); resolve(); }, skip);
  });
}
