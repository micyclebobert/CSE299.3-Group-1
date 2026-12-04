// =============================================================================
// src/editor/freeRows.js
// -----------------------------------------------------------------------------
// Picks free qubit rows nearest a target row (ties go to the upper row). Pure.
// =============================================================================

export function nearestFreeRows(numQubits, usedRows, target, count) {
  const free = [];
  for (let r = 0; r < numQubits; r += 1) if (!usedRows.has(r)) free.push(r);
  free.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
  return free.slice(0, count);
}

export const freeRows = Object.freeze({
  nearestFreeRows,
});
