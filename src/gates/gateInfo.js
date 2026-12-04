// =============================================================================
// src/gates/gateInfo.js
// -----------------------------------------------------------------------------
// Frozen display metadata for every registered gate: names, plain-language
// descriptions, effect on |0> and |1>, Bloch action and matrix data. Pure data
// derived from basis.js / param.js; no formatting (the UI formats), no DOM.
// Injected into the UI and ai/ leaves exclusively through main.js.
//
// matrix kinds:
//   { kind: 'fixed', entries }   2x2 [[{re,im},{re,im}],[...]] from the flat tuple
//   { kind: 'param', entries }   entries(theta) -> 2x2 entries from param.js
//   { kind: 'text',  text }      multi-qubit kernel described in words
// bloch: { axis: 'x'|'y'|'z'|'x+z', angleRad } (angleRad null = the gate's theta)
// or null for gates acting on several qubits.
// =============================================================================

import { I, X, Y, Z, H, S, T } from './basis.js';
import { Cu1, Rx, Ry, Rz } from './param.js';

// Flat 8-tuple [re00, im00, re01, im01, re10, im10, re11, im11] -> 2x2 {re, im} entries.
export function tupleToEntries(tuple) {
  const at = (k) => ({ re: tuple[2 * k], im: tuple[2 * k + 1] });
  return [[at(0), at(1)], [at(2), at(3)]];
}

const fixed = (tuple) => Object.freeze({ kind: 'fixed', entries: tupleToEntries(tuple) });
const param = (build) => Object.freeze({ kind: 'param', entries: (theta) => tupleToEntries(build(theta)) });
const text = (value) => Object.freeze({ kind: 'text', text: value });

function entry(name, fields) {
  return Object.freeze({ name, ...fields, bloch: fields.bloch ? Object.freeze(fields.bloch) : null });
}

const TABLE = {
  I: entry('I', {
    fullName: 'Identity', family: 'single',
    summary: 'Does nothing; leaves the qubit unchanged.',
    detail: 'The identity gate keeps both |0⟩ and |1⟩ exactly as they are. It is a placeholder that holds a qubit in place for one column.',
    onZero: '|0⟩ → |0⟩', onOne: '|1⟩ → |1⟩',
    bloch: { axis: 'z', angleRad: 0 }, matrix: fixed(I),
  }),
  X: entry('X', {
    fullName: 'Pauli-X (NOT)', family: 'single',
    summary: 'Flips |0⟩ and |1⟩, a half turn about the X axis.',
    detail: 'The quantum NOT gate swaps the amplitudes of |0⟩ and |1⟩, so a definite 0 becomes a definite 1 and back.',
    onZero: '|0⟩ → |1⟩', onOne: '|1⟩ → |0⟩',
    bloch: { axis: 'x', angleRad: Math.PI }, matrix: fixed(X),
  }),
  Y: entry('Y', {
    fullName: 'Pauli-Y', family: 'single',
    summary: 'A half turn about the Y axis; flips the bit and adds a phase.',
    detail: 'Swaps |0⟩ and |1⟩ like X, but also gives the result a factor of i or -i, which changes the relative phase.',
    onZero: '|0⟩ → i|1⟩', onOne: '|1⟩ → -i|0⟩',
    bloch: { axis: 'y', angleRad: Math.PI }, matrix: fixed(Y),
  }),
  Z: entry('Z', {
    fullName: 'Pauli-Z', family: 'single',
    summary: 'Flips the sign of |1⟩ (phase flip); |0⟩ is unchanged.',
    detail: 'Leaves |0⟩ alone and multiplies |1⟩ by -1. Measuring right away shows no change, but it matters once states are superposed.',
    onZero: '|0⟩ → |0⟩', onOne: '|1⟩ → -|1⟩',
    bloch: { axis: 'z', angleRad: Math.PI }, matrix: fixed(Z),
  }),
  H: entry('H', {
    fullName: 'Hadamard', family: 'single',
    summary: 'Turns |0⟩ or |1⟩ into an equal superposition.',
    detail: 'Maps |0⟩ to (|0⟩ + |1⟩)/√2 and |1⟩ to (|0⟩ - |1⟩)/√2, so a measurement afterwards is a fair coin flip.',
    onZero: '|0⟩ → (|0⟩ + |1⟩)/√2', onOne: '|1⟩ → (|0⟩ - |1⟩)/√2',
    bloch: { axis: 'x+z', angleRad: Math.PI }, matrix: fixed(H),
  }),
  S: entry('S', {
    fullName: 'S (phase, π/2)', family: 'phase',
    summary: 'Multiplies |1⟩ by i, a quarter turn about the Z axis.',
    detail: 'Leaves |0⟩ untouched and rotates the phase of |1⟩ by 90 degrees. Two S gates in a row make a Z gate.',
    onZero: '|0⟩ → |0⟩', onOne: '|1⟩ → i|1⟩',
    bloch: { axis: 'z', angleRad: Math.PI / 2 }, matrix: fixed(S),
  }),
  T: entry('T', {
    fullName: 'T (phase, π/4)', family: 'phase',
    summary: 'Multiplies |1⟩ by e^(iπ/4), an eighth turn about the Z axis.',
    detail: 'Leaves |0⟩ untouched and rotates the phase of |1⟩ by 45 degrees. Two T gates in a row make an S gate.',
    onZero: '|0⟩ → |0⟩', onOne: '|1⟩ → e^(iπ/4)|1⟩',
    bloch: { axis: 'z', angleRad: Math.PI / 4 }, matrix: fixed(T),
  }),
  Rx: entry('Rx', {
    fullName: 'Rotation about X', family: 'rotation',
    summary: 'Rotates the qubit about the X axis of the Bloch sphere by θ.',
    detail: 'A continuous rotation about the X axis. At θ = π it behaves like X (up to a global phase); at θ = 0 it does nothing.',
    onZero: '|0⟩ → cos(θ/2)|0⟩ - i sin(θ/2)|1⟩', onOne: '|1⟩ → -i sin(θ/2)|0⟩ + cos(θ/2)|1⟩',
    bloch: { axis: 'x', angleRad: null }, matrix: param(Rx),
  }),
  Ry: entry('Ry', {
    fullName: 'Rotation about Y', family: 'rotation',
    summary: 'Rotates the qubit about the Y axis of the Bloch sphere by θ.',
    detail: 'A continuous rotation about the Y axis using only real amplitudes. At θ = π/2 it turns |0⟩ into an equal superposition.',
    onZero: '|0⟩ → cos(θ/2)|0⟩ + sin(θ/2)|1⟩', onOne: '|1⟩ → -sin(θ/2)|0⟩ + cos(θ/2)|1⟩',
    bloch: { axis: 'y', angleRad: null }, matrix: param(Ry),
  }),
  Rz: entry('Rz', {
    fullName: 'Rotation about Z', family: 'rotation',
    summary: 'Rotates the qubit about the Z axis of the Bloch sphere by θ.',
    detail: 'A continuous rotation about the Z axis: it changes only the relative phase between |0⟩ and |1⟩, never their probabilities.',
    onZero: '|0⟩ → e^(-iθ/2)|0⟩', onOne: '|1⟩ → e^(iθ/2)|1⟩',
    bloch: { axis: 'z', angleRad: null }, matrix: param(Rz),
  }),
  Cu1: entry('Cu1', {
    fullName: 'Controlled phase', family: 'rotation',
    summary: 'Multiplies |11⟩ by e^(iθ) when the control is |1⟩.',
    detail: 'Applies a phase of θ to the target only when every control is |1⟩. Because only |11⟩ is phased, control and target are interchangeable. The matrix shown is the phase applied to the target.',
    onZero: '|0⟩ → |0⟩ (target)', onOne: '|1⟩ → e^(iθ)|1⟩ (target, controls on)',
    bloch: null, matrix: param(Cu1),
  }),
  CNOT: entry('CNOT', {
    fullName: 'Controlled-NOT', family: 'multi',
    summary: 'Flips the target qubit when the control qubit is |1⟩.',
    detail: 'Two-qubit gate that applies X to the target only if the control is |1⟩. With the control in superposition it creates entanglement.',
    onZero: 'control |0⟩: target unchanged', onOne: 'control |1⟩: target flipped',
    bloch: null, matrix: text('flips target when all controls are 1'),
  }),
  CZ: entry('CZ', {
    fullName: 'Controlled-Z', family: 'multi',
    summary: 'Flips the sign of |11⟩; symmetric in its two qubits.',
    detail: 'Applies Z to the target only if the control is |1⟩, which just negates the |11⟩ amplitude. Either qubit can be called the control.',
    onZero: 'control |0⟩: target unchanged', onOne: 'control |1⟩: target gets Z (|1⟩ → -|1⟩)',
    bloch: null, matrix: text('negates the |11⟩ amplitude; all other amplitudes unchanged'),
  }),
  SWAP: entry('SWAP', {
    fullName: 'SWAP', family: 'multi',
    summary: 'Exchanges the states of two qubits.',
    detail: 'Swaps the full states of the two rows, so whatever was on one row ends up on the other. Basis states |01⟩ and |10⟩ trade places.',
    onZero: '|01⟩ → |10⟩', onOne: '|10⟩ → |01⟩',
    bloch: null, matrix: text('exchanges the amplitudes of |01⟩ and |10⟩'),
  }),
  Toffoli: entry('Toffoli', {
    fullName: 'Toffoli (CCNOT)', family: 'multi',
    summary: 'Flips the target only when both controls are |1⟩.',
    detail: 'A three-qubit controlled-controlled-NOT: the target is flipped only if both control rows are |1⟩. It is the reversible AND gate.',
    onZero: 'any control |0⟩: target unchanged', onOne: 'both controls |1⟩: target flipped',
    bloch: null, matrix: text('flips target when all controls are 1'),
  }),
};

export const gateInfo = Object.freeze(TABLE);

export function getGateInfo(name) {
  return Object.prototype.hasOwnProperty.call(gateInfo, name) ? gateInfo[name] : null;
}

// name -> one-line summary map, the shape the ai/ leaf accepts.
export function gateDescriptions() {
  const out = {};
  for (const [name, info] of Object.entries(gateInfo)) out[name] = info.summary;
  return out;
}
