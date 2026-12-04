// =============================================================================
// src/ui/details/summaryCard.js
// -----------------------------------------------------------------------------
// Pure card model for "nothing selected": circuit size, gate counts, the
// debugger step and the three most likely outcomes at that step.
// =============================================================================

import { ketLabel } from './ketLabel.js';

export function gateCounts(circuit) {
  const counts = new Map();
  for (const column of circuit.columns) {
    for (const gate of column.gates) {
      const name = gate.subcircuit !== undefined ? gate.subcircuit : gate.name;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function topOutcomes(state, k = 3) {
  if (!state) return null;
  const n = state.numQubits();
  const out = [];
  for (let i = 0; i < state.size(); i += 1) {
    const p = state.probability(i);
    if (p > 1e-9) out.push({ index: i, label: ketLabel(i, n), prob: p });
  }
  return out.sort((a, b) => b.prob - a.prob || a.index - b.index).slice(0, k);
}

export function summaryCardModel({ circuit, step, total, stepLabel = null, state, note = '', lesson = '' }) {
  const counts = gateCounts(circuit);
  return {
    note,
    lesson,
    qubits: circuit.numQubits,
    columns: circuit.columns.length,
    totalGates: counts.reduce((sum, c) => sum + c.count, 0),
    counts,
    step, total, stepLabel,
    outcomes: topOutcomes(state),
  };
}

export const summaryCard = Object.freeze({
  gateCounts,
  topOutcomes,
  summaryCardModel,
});
