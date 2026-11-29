// Service vehicles may use both directions of the existing road graph.
export function clinicRoute(state, start) {
  const queue = [start];
  const previous = new Map([[start, null]]);
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index];
    if (state.getTile(id)?.type === 'HOSPITAL') {
      const path = [];
      for (let at = id; at !== null; at = previous.get(at)) path.push(at);
      return path.reverse();
    }
    for (const direction of [1, -1]) {
      for (const next of state.mapRuntime.getNextOptions(id, direction)) {
        if (previous.has(next)) continue;
        previous.set(next, id);
        queue.push(next);
      }
    }
  }
  return [];
}

// The road tile remains the discharge point, including in V11 saves.
export function admitToHospital(state, patient, turns, cause) {
  const previous = patient.hospitalTurns || 0;
  if (previous >= turns) return;
  patient.hospitalTurns = turns;
  const type = previous ? 'HOSPITAL_STAY_EXTENDED' : 'CLINIC_PICKUP';
  state.pendingDomainEvents.push({ type, playerId: patient.id, tileId: patient.currentTile, cause, duration: turns });
  state.addLog(`🏥 ${patient.name} 因${cause}${previous ? '延长疗养至' : '入院，暂停行动'} ${turns} 回合。`, 'danger');
  if (patient === state.getCurrentPlayer() && state.phase === 'PRE_ROLL_ACTION') state.phase = 'LANDING_ACTION';
}
