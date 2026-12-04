// =============================================================================
// src/ui/learn/walkthroughDefs.js
// -----------------------------------------------------------------------------
// The four authored walkthroughs. Steps check the circuit and the final state
// through the context from walkthroughContext.js; `target` names the UI to
// highlight (CSS selector or "canvas:<region>"). Rows and columns are 0-based
// indices in code; the text counts columns from 1. `show(app, ui)` performs the
// step through the controller ("Show me"); `observe: true` marks a read-only step whose check passes on arrival; `final: true` means the step reads the
// end state, so the playhead jumps to the end of the circuit when it starts.
// =============================================================================

import { Condition as C } from '../analysis/Condition.js';

const CANVAS = '#circuit';
const PALETTE = '#gate-palette';
const near = (row) => [C.qubitP1(row, '>', 0.49), C.qubitP1(row, '<', 0.51)];
const equator = (row) => [...near(row), C.entanglement(row, '<', 0.005)];
const isOne = (row) => C.qubitP1(row, '>', 0.99);
const hOn = (ctx, row) => ctx.find('H', (g) => g.target === row).length > 0;
const rowsOf = (g) => [g.target, ...g.controls.map((c) => c.row)].sort();
const joins01 = (g) => g.controls.length === 1 && rowsOf(g).join() === '0,1';
const TWO_PI = 2 * Math.PI;
const isPi = (g) => Math.abs(((((g.thetaRad ?? 0) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI) < 1e-6;
const firstH = (ctx) => ctx.placed('H', (g) => g.target === 0)[0];
const laterThanH = (ctx, entry) => entry.column > (firstH(ctx)?.column ?? -1);

// Puts `name` on (column, row), replacing whatever occupies that cell.
function place(app, column, row, name) {
  const gates = app.currentCircuit.columns[column]?.gates ?? [];
  const here = gates.find((g) => g.rows.includes(row));
  if (here && here.name === name && here.target === row) return;
  if (here) app.deleteGate(column, here.target);
  app.placeGateAt(column, row, name);
}
const ensureRows = (app, n) => { while (app.numQubits < n) app.addQubitRow(); };
const bloch = (app, ui) => ui.showTab('bloch');

const superposition = {
  id: 'superposition', title: 'Superposition', description: 'Put one qubit into an equal superposition and read it three ways.',
  summary: 'H turned |0⟩ into (|0⟩ + |1⟩)/√2: P(1) = 50% and the Bloch arrow lies on the equator.',
  steps: [
    { title: 'Put q0 in superposition', body: 'Pick the H (Hadamard) gate in the palette and click row q0, column 1 of the circuit.', target: PALETTE,
      hint: 'Select H in the Gates side bar, then click the first cell of row q0.', check: (ctx) => hOn(ctx, 0), show: (app) => place(app, 0, 0, 'H') },
    { title: 'Select row q0', body: 'Click the q0 label on the left of the canvas. The Details panel shows P(0) and P(1): both are 50%.', target: 'canvas:row-0', final: true,
      hint: 'Click the label q0 at the start of the row.', check: (ctx) => ctx.selectedRows.includes(0) && ctx.holds(...near(0)), show: (app) => app.selectRow(0) },
    { title: 'Find it on the Bloch sphere', body: 'Open the Bloch Spheres tab. The arrow of q0 points along the equator: an equal mix of up (|0⟩) and down (|1⟩).', target: '#tabbtn-bloch', final: true,
      hint: 'Click the Bloch Spheres tab below the circuit.', check: (ctx) => ctx.tab === 'bloch' && ctx.holds(...equator(0)), show: bloch },
  ],
};

const entanglement = {
  id: 'entanglement', title: 'Entanglement', description: 'Build a Bell state and watch the qubits lose their own identity.',
  summary: 'The Bell state (|00⟩ + |11⟩)/√2 cannot be split per qubit: both rows show an entanglement badge and a shrunken Bloch arrow.',
  steps: [
    { title: 'Select both qubits', body: 'We will link q0 and q1. Click the q0 label, then Shift+click the q1 label. Details shows each qubit on its own, both still in |0⟩.', target: 'canvas:grid',
      hint: 'Click q0, then Shift+click q1.', check: (ctx) => ctx.numQubits >= 2 && ctx.selectedRows.includes(0) && ctx.selectedRows.includes(1),
      show: (app) => { ensureRows(app, 2); app.selectRow(0); app.selectRow(1, { extend: true }); } },
    { title: 'Superpose q0', body: 'Pick H in the palette and click row q0, column 1.', target: PALETTE,
      hint: 'Select H in the Gates side bar, then click the first cell of row q0.', check: (ctx) => hOn(ctx, 0), show: (app) => place(app, 0, 0, 'H') },
    { title: 'Entangle with a CNOT', body: 'Pick CNOT and click row q1 in column 2. The control is placed on the nearest free row, q0. To move or flip a control, select the gate and use Controls in the Details panel.', target: 'canvas:column-1',
      hint: 'A CNOT between q0 and q1, in any direction, in a column after the H.',
      check: (ctx) => ctx.placed(['CNOT', 'X'], joins01).some((e) => laterThanH(ctx, e)),
      show: (app) => { ensureRows(app, 2); place(app, 1, 1, 'CNOT'); } },
    { title: 'Read the Bell state', body: 'The row-end readouts show an entanglement badge on both rows: each qubit alone is now maximally mixed.', target: 'canvas:readouts', final: true, observe: true,
      hint: 'Both outcomes |00⟩ and |11⟩ should read 50%.', check: (ctx) => ctx.holds(C.basisProb(0, '>', 0.49), C.basisProb(3, '>', 0.49), C.entanglement(0, '>', 0.49)) },
    { title: 'Watch the Bloch arrow shrink', body: 'Open the Bloch Spheres tab. The arrows of q0 and q1 have collapsed to the centre: a short arrow means entangled.', target: '#tabbtn-bloch', final: true,
      hint: 'Click the Bloch Spheres tab.', check: (ctx) => ctx.tab === 'bloch' && ctx.holds(C.entanglement(0, '>', 0.49)), show: bloch },
  ],
};

const interference = {
  id: 'interference', title: 'Interference', description: 'Amplitudes can cancel: a Z between two H gates flips a bit.',
  summary: 'Amplitudes add with their phases. Without the Z, H then H would cancel the |1⟩ part and return to |0⟩; the Z flips a sign so the |0⟩ part cancels instead.',
  steps: [
    { title: 'Apply H once', body: 'Place H on row q0, column 1. The qubit is in superposition.', target: PALETTE,
      hint: 'Select H, click row q0 column 1.', check: (ctx) => hOn(ctx, 0), show: (app) => place(app, 0, 0, 'H') },
    { title: 'Add Z next to it', body: 'Place Z on q0 in column 2. Z flips the sign of the |1⟩ amplitude. The probabilities do not change (still 50/50), only the hidden phase.', target: CANVAS, final: true,
      hint: 'Row q0 should read H, Z.', check: (ctx) => ctx.rowSequence(0).join() === 'H,Z' && ctx.holds(...near(0)), show: (app) => place(app, 1, 0, 'Z') },
    { title: 'Apply H again', body: 'Place a second H on q0 in column 3. Without the Z the two H gates would cancel and give |0⟩. With the Z the paths to |0⟩ cancel, so q0 ends in |1⟩.', target: CANVAS, final: true,
      hint: 'Row q0 should read H, Z, H and P(q0 = 1) should be 100%.', check: (ctx) => ctx.rowSequence(0).join() === 'H,Z,H' && ctx.holds(isOne(0)), show: (app) => place(app, 2, 0, 'H') },
  ],
};

const kickback = {
  id: 'kickback', title: 'Phase kickback', description: 'A controlled phase acts on the target but changes the control.',
  summary: 'The target stayed in |1⟩, yet the control changed: its phase was kicked back, and the second H turned that phase into a visible flip.',
  steps: [
    { title: 'Superpose the control (q0)', body: 'Place H on row q0, column 1. Row q1 will be the target.', target: PALETTE,
      hint: 'Select H and click row q0.', check: (ctx) => ctx.numQubits >= 2 && hOn(ctx, 0), show: (app) => { ensureRows(app, 2); place(app, 0, 0, 'H'); } },
    { title: 'Set the target (q1) to |1⟩', body: 'Place X on row q1, column 1. The target is an eigenstate of the phase gate, so it will not change.', target: PALETTE, final: true,
      hint: 'Select X and click row q1.', check: (ctx) => ctx.find('X', (g) => g.target === 1 && g.controls.length === 0).length > 0 && ctx.holds(isOne(1)), show: (app) => place(app, 0, 1, 'X') },
    { title: 'Add the controlled phase', body: 'Pick CZ and click row q1 in column 2: the control lands on q0. (Cu1 with its angle set to π in Details does the same.) Nothing on q1 changes, but the phase of q0’s |1⟩ part flips.', target: CANVAS,
      hint: 'A CZ, or a Cu1 of π, between q0 and q1 in a column after the H and X.',
      check: (ctx) => ctx.placed(['CZ', 'Cu1'], (g) => joins01(g) && (g.name === 'CZ' || isPi(g))).some((e) => e.column >= 1),
      show: (app) => { ensureRows(app, 2); place(app, 1, 1, 'CZ'); } },
    { title: 'Reveal the kicked-back phase', body: 'Place H on q0 in column 3. The phase on the control now shows up as a bit flip: q0 reads |1⟩ even though it was only a control.', target: 'canvas:row-0', final: true,
      hint: 'P(q0 = 1) should be 100%.', check: (ctx) => ctx.placed('H', (g) => g.target === 0).length >= 2 && ctx.holds(isOne(0), isOne(1)), show: (app) => place(app, 2, 0, 'H') },
  ],
};

export const walkthroughDefs = Object.freeze([superposition, entanglement, interference, kickback]);
