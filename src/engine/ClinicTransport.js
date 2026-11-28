import { clinicRoute } from '../game/HospitalRules.js';
import { quietMotion } from './EffectTimeline.js';
import { showClinicPickup } from './ClinicPickup.js';

export class ClinicTransport {
  constructor(view, board, pawns, state, handBack) {
    Object.assign(this, { view, board, pawns, state, handBack });
    this.controller = new AbortController();
    this.pending = null;
  }

  clear() {
    this.controller.abort();
    this.controller = new AbortController();
    this.pending = null;
  }

  place(pawn, tileId) {
    const position = this.board.tilePositions[tileId];
    if (!position) return;
    pawn.currentTile = tileId;
    pawn.mesh.position.copy(position).add(this.pawns.getPawnOffset(pawn.id));
  }

  syncPatient(pawn) {
    const player = this.state.players[pawn.id];
    if (!player || pawn.pickupPending) return;
    if (player.hospitalTurns > 0) {
      // A save stores the discharge tile and remaining stay. Rebuild only the visual position.
      const clinic = clinicRoute(this.state, player.currentTile).at(-1) ?? player.currentTile;
      if (pawn.currentTile !== clinic) this.place(pawn, clinic);
      pawn.atClinic = true;
    } else if (pawn.atClinic) {
      this.place(pawn, player.currentTile);
      pawn.atClinic = false;
    }
  }

  sync() {
    for (const pawn of this.pawns.pawns) this.syncPatient(pawn);
  }

  enqueue(event) {
    const pawn = this.pawns.pawns[event.playerId];
    if (!pawn || pawn.pickupPending) return;
    if (quietMotion() || !this.state.players[pawn.id]?.hospitalTurns) {
      this.syncPatient(pawn);
      return;
    }
    const { signal } = this.controller;
    const path = clinicRoute(this.state, event.tileId);
    const points = path.map(id => this.board.tilePositions[id]);
    const entrance = this.board.specialTileMeshes.get(path.at(-1));
    if (entrance && points.length) {
      const curb = points.at(-1).clone().lerp(entrance.position, .48);
      curb.y = points.at(-1).y;
      points.push(curb);
    }
    // ADVANCE_MOVE publishes the incident before the controller animates its last step.
    if (pawn.currentTile !== event.tileId) this.place(pawn, event.tileId);
    pawn.pickupPending = true;
    const pickup = Promise.resolve(this.pending).then(async () => {
      let ownedCamera;
      try {
        ownedCamera = await showClinicPickup(this.view, pawn, points, signal);
      } finally {
        pawn.pickupPending = false;
        if (!signal.aborted) this.syncPatient(pawn);
        if (this.pending === pickup) {
          this.pending = null;
          if (ownedCamera && pawn.mesh.parent && !signal.aborted) this.handBack();
        }
      }
    });
    this.pending = pickup;
  }
}
