// =============================================================================
// src/ui/learn/walkthroughContext.js
// -----------------------------------------------------------------------------
// Builds the read-only context passed to Walkthrough step checks: the circuit,
// the state buffers at the step being viewed, the canvas selection and the active bottom tab, plus
// small helpers (gate lookup, per-row gate sequence, Condition evaluation).
// makeWalkthroughContext is pure; walkthroughContext reads the app controller.
// =============================================================================

import { Condition } from '../analysis/Condition.js';

const MAX_QUBITS = 12;

export function makeWalkthroughContext({ circuit, state = null, step = 0, selection = null, tab = '' }) {
  const gates = [];
  circuit.columns.forEach((column, index) => { for (const gate of column.gates) gates.push({ gate, column: index }); });
  const re = state ? Float64Array.from({ length: state.size() }, (_, i) => state.getRe(i)) : null;
  const im = state ? Float64Array.from({ length: state.size() }, (_, i) => state.getIm(i)) : null;
  return Object.freeze({
    circuit, numQubits: circuit.numQubits, step, tab, hasState: re !== null,
    selectedRows: selection ? [...selection.rows, ...selection.cells.map((c) => c.row)] : [],
    // Gates (in column order) matching name(s) and an optional predicate.
    find: (names, test = () => true) => gates.filter(({ gate }) => [].concat(names).includes(gate.name) && test(gate)).map(({ gate }) => gate),
    // Like find, but each match is { gate, column } (column is the 0-based circuit column).
    placed: (names, test = () => true) => gates.filter(({ gate }) => [].concat(names).includes(gate.name) && test(gate)),
    // Names of the gates targeting `row`, in column order.
    rowSequence: (row) => gates.filter(({ gate }) => gate.target === row).map(({ gate }) => gate.name),
    // Condition on the state at `step` (false when no state is available).
    holds: (...conditions) => re !== null && conditions.every((c) => Condition.evaluate(c, re, im, circuit.numQubits, step)),
  });
}

export function walkthroughContext(app, { tab = () => '' } = {}) {
  const circuit = app.currentCircuit;
  // The state the user is looking at (the debugger step), not the end of the circuit.
  const step = app.getCurrentStep();
  const state = circuit.numQubits <= MAX_QUBITS && app.hasInspector() ? app.getStateAtStep(step) : null;
  return makeWalkthroughContext({ circuit, state, step, selection: app.getSelection(), tab: tab() });
}
