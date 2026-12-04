// =============================================================================
// src/ui/learn/walkthroughDefs.js
// -----------------------------------------------------------------------------
// The four authored walkthroughs. Steps check the circuit and the final state
// through the context from walkthroughContext.js; `target` names the UI to
// highlight (CSS selector or "canvas:<region>"). Rows are 0-based indices.
// =============================================================================

import { Condition as C } from '../analysis/Condition.js';

const CANVAS = '#circuit';
const PALETTE = '#gate-palette';
const near = (row) => [C.qubitP1(row, '>', 0.49), C.qubitP1(row, '<', 0.51)];
const equator = (row) => [...near(row), C.entanglement(row, '<', 0.01)];
const isOne = (row) => C.qubitP1(row, '>', 0.99);
const controlledOn = (gate, row) => gate.controls.some((c) => c.row === row && c.on);
const hOn = (ctx, row) => ctx.find('H', (g) => g.target === row).length > 0;

const superposition = {
  id: 'superposition', title: 'Superposition', description: 'Put one qubit into an equal superposition and read it three ways.',
  summary: 'H turned |0⟩ into (|0⟩ + |1⟩)/√2: P(1) = 50% and the Bloch arrow lies on the equator.',
  steps: [
    { title: 'Put q0 in superposition', body: 'Pick the H (Hadamard) gate in the palette and click row q0, column 1 of the circuit.', target: PALETTE,
      hint: 'Select H in the Gates side bar, then click the first cell of row q0.', check: (ctx) => hOn(ctx, 0) },
    { title: 'Select row q0', body: 'Click the q0 label on the left of the canvas. The Details panel shows P(0) and P(1): both are 50%.', target: 'canvas:row-0',
      hint: 'Click the label q0 at the start of the row.', check: (ctx) => ctx.selectedRows.includes(0) && ctx.holds(...near(0)) },
    { title: 'Find it on the Bloch sphere', body: 'Open the Bloch Spheres tab. The arrow of q0 points along the equator: an equal mix of up (|0⟩) and down (|1⟩).', target: '#tabbtn-bloch',
      hint: 'Click the Bloch Spheres tab below the circuit.', check: (ctx) => ctx.tab === 'bloch' && ctx.holds(...equator(0)) },
  ],
};

const entanglement = {
  id: 'entanglement', title: 'Entanglement', description: 'Build a Bell state and watch the qubits lose their own identity.',
  summary: 'The Bell state (|00⟩ + |11⟩)/√2 cannot be split per qubit: both rows show an entanglement badge and a shrunken Bloch arrow.',
  steps: [
    { title: 'Use two qubits', body: 'The circuit needs at least two rows. Use "Add Qubit Row" in the toolbar.', target: '#btn-add-row',
      hint: 'Click Add Qubit Row once.', check: (ctx) => ctx.numQubits >= 2 },
    { title: 'Superpose q0', body: 'Place H on row q0, column 1.', target: PALETTE,
      hint: 'Select H in the palette and click row q0.', check: (ctx) => hOn(ctx, 0) },
    { title: 'Entangle with a CNOT', body: 'Place CNOT in column 2 with its control on q0 and its target on q1.', target: CANVAS,
      hint: 'Pick CNOT, click row q0 for the control, then row q1.', check: (ctx) => ctx.find(['CNOT', 'X'], (g) => g.target === 1 && controlledOn(g, 0)).length > 0 },
    { title: 'Read the Bell state', body: 'The row-end readouts show an entanglement badge on both rows: each qubit alone is now maximally mixed.', target: 'canvas:readouts',
      hint: 'Both outcomes |00⟩ and |11⟩ should read 50%.', check: (ctx) => ctx.holds(C.basisProb(0, '>', 0.49), C.basisProb(3, '>', 0.49), C.entanglement(0, '>', 0.99)) },
    { title: 'Watch the Bloch arrow shrink', body: 'Open the Bloch Spheres tab. The arrows of q0 and q1 have collapsed to the centre: a short arrow means entangled.', target: '#tabbtn-bloch',
      hint: 'Click the Bloch Spheres tab.', check: (ctx) => ctx.tab === 'bloch' && ctx.holds(C.entanglement(0, '>', 0.99)) },
  ],
};

const interference = {
  id: 'interference', title: 'Interference', description: 'Amplitudes can cancel: H twice undoes itself, H-Z-H flips a bit.',
  summary: 'Amplitudes add with their phases. H-H cancels the |1⟩ part; the Z in H-Z-H flips the sign so the |0⟩ part cancels instead.',
  steps: [
    { title: 'Apply H once', body: 'Place H on row q0, column 1. The qubit is in superposition.', target: PALETTE,
      hint: 'Select H, click row q0 column 1.', check: (ctx) => hOn(ctx, 0) },
    { title: 'Apply H again: back to |0⟩', body: 'Place a second H on q0 in column 2. The two paths to |1⟩ cancel, so P(|0⟩) returns to 100%.', target: CANVAS,
      hint: 'Row q0 should read H, H.', check: (ctx) => ctx.find('H', (g) => g.target === 0).length >= 2 && ctx.holds(C.basisProb(0, '>', 0.99)) },
    { title: 'Insert Z between the H gates', body: 'Make the row read H, Z, H: drag the second H to column 3 and place Z in column 2. Z flips the sign of the |1⟩ amplitude, so now the paths to |0⟩ cancel.', target: CANVAS,
      hint: 'The final state is |1⟩: P(q0 = 1) = 100%.', check: (ctx) => ctx.rowSequence(0).join(',') === 'H,Z,H' && ctx.holds(isOne(0)) },
  ],
};

const kickback = {
  id: 'kickback', title: 'Phase kickback', description: 'A controlled phase acts on the target but changes the control.',
  summary: 'The target stayed in |1⟩, yet the control changed: its phase was kicked back, and the second H turned that phase into a visible flip.',
  steps: [
    { title: 'Superpose the control (q0)', body: 'Place H on row q0, column 1.', target: PALETTE,
      hint: 'Select H and click row q0.', check: (ctx) => ctx.numQubits >= 2 && hOn(ctx, 0) },
    { title: 'Set the target (q1) to |1⟩', body: 'Place X on row q1, column 1. The target is an eigenstate of the phase gate, so it will not change.', target: PALETTE,
      hint: 'Select X and click row q1.', check: (ctx) => ctx.find('X', (g) => g.target === 1 && g.controls.length === 0).length > 0 && ctx.holds(isOne(1)) },
    { title: 'Add the controlled phase', body: 'Place CZ in column 2 (or a controlled T) with the control on q0 and the target on q1. Nothing on q1 changes, but the phase of q0’s |1⟩ part flips.', target: CANVAS,
      hint: 'Pick CZ, click q0 then q1.', check: (ctx) => ctx.find(['CZ', 'CP', 'Z', 'T', 'S'], (g) => g.controls.length > 0 && (controlledOn(g, 0) || g.target === 0)).length > 0 },
    { title: 'Reveal the kicked-back phase', body: 'Place H on q0 in column 3. The phase on the control now shows up as a bit flip: q0 reads |1⟩ even though it was only a control.', target: 'canvas:row-0',
      hint: 'P(q0 = 1) should be 100%.', check: (ctx) => ctx.find('H', (g) => g.target === 0).length >= 2 && ctx.holds(isOne(0), isOne(1)) },
  ],
};

export const walkthroughDefs = Object.freeze([superposition, entanglement, interference, kickback]);
