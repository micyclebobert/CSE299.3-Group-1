// =============================================================================
// src/examples/exampleCatalog.js
// -----------------------------------------------------------------------------
// Catalog of ready-made example circuits for the Examples gallery and the
// Welcome tab. Algorithm circuits come from src/algorithms/* builders; the small
// ones are hand-built. Imported only by main.js and injected into the UI.
//
// Each example: { id, title, description, note, tags, numQubits, circuit,
// sizes? }. `note` is the short "What to look for" text shown in the Details
// summary card. Examples with `sizes` (Grover, QFT) come in several qubit
// counts: `sizes` lists { numQubits, title, note, circuit } for each one, and
// the top-level fields hold the default size. The Examples card offers a
// selector for them.
// Little-endian: row 0 is the least significant bit of a basis label.
//
// Layering: imports circuit/ and algorithms/ only. DOM-free.
// =============================================================================

import { Gate, GateColumn } from '../circuit/GateColumn.js';
import { Circuit } from '../circuit/Circuit.js';
import { deutschJozsa } from '../algorithms/dj.js';
import { grover } from '../algorithms/grover.js';
import { qft } from '../algorithms/qft.js';
import { shor } from '../algorithms/shor.js';

const g = (name, target, options = {}) => new Gate({ name, target, ...options });
const ctl = (...rows) => rows.map((row) => ({ row, on: true }));
const cnot = (control, target) => g('CNOT', target, { controls: ctl(control) });
const cz = (control, target) => g('CZ', target, { controls: ctl(control) });
const ccz = (a, b, target) => [g('H', target), g('Toffoli', target, { controls: ctl(a, b) }), g('H', target)];
// One column per list of gates; gates in a column must act on distinct rows.
const circuit = (numQubits, ...columns) => new Circuit({ numQubits, columns: columns.map((gates) => new GateColumn({ gates })) });
const rowsOf = (n) => Array.from({ length: n }, (_, q) => q);

function phaseKickback() {
  return circuit(2, [g('H', 0), g('X', 1)], [cz(0, 1)], [g('H', 0)]);
}

function teleportation() {
  return circuit(3,
    [g('Ry', 0, { thetaRad: 1 }), g('H', 1)],
    [cnot(1, 2)],
    [cnot(0, 1)],
    [g('H', 0)],
    [cnot(1, 2)],
    [cz(0, 2)]);
}

function superdenseCoding() {
  return circuit(2, [g('H', 0)], [cnot(0, 1)], [g('X', 0)], [g('Z', 0)], [cnot(0, 1)], [g('H', 0)]);
}

// Multi-controlled Z on all n rows: flips the phase of |11…1⟩ only.
function allOnesPhaseFlip(n) {
  return [g('Z', n - 1, { controls: ctl(...rowsOf(n - 1)) })];
}

// Grover diffusion 2|+…+⟩⟨+…+| − 1, written as H X (phase flip) X H on every row.
function diffusion(n, phaseFlip) {
  const wrap = (name) => rowsOf(n).map((q) => g(name, q));
  return [...wrap('H'), ...wrap('X'), ...phaseFlip, ...wrap('X'), ...wrap('H')];
}

// Grover search for the marked state |11…1⟩ with the optimal ⌊π/4·√N⌋ iterations.
function groverSize(n) {
  const N = 2 ** n;
  const iterations = Math.floor((Math.PI / 4) * Math.sqrt(N));
  const successProbability = Math.sin((2 * iterations + 1) * Math.asin(1 / Math.sqrt(N))) ** 2;
  return {
    circuit: grover(n, allOnesPhaseFlip(n), diffusion(n, allOnesPhaseFlip(n)), iterations),
    note: `After ${iterations} iteration${iterations === 1 ? '' : 's'} P(|${'1'.repeat(n)}⟩) = ${successProbability.toFixed(3)}, the largest of the ${N} outcomes. Step through the oracle and diffusion to watch the amplitude move onto the marked state.`,
  };
}

// QFT of the basis state |5⟩ (|1⟩ for n = 2): flat magnitudes, evenly rotating phases.
function qftSize(n) {
  const N = 2 ** n;
  const input = 5 % N;
  const prep = rowsOf(n).filter((q) => (input >> q) & 1).map((q) => g('X', q));
  const base = qft(n);
  const columns = prep.length > 0 ? [new GateColumn({ gates: prep }), ...base.columns] : base.columns;
  return {
    circuit: new Circuit({ numQubits: n, columns }),
    note: `QFT of |${input.toString(2).padStart(n, '0')}⟩: all ${N} outcomes have probability 1/${N}. The information sits in the phase pattern of the amplitudes.`,
  };
}

// Sized examples: one circuit per qubit count, default at `def`.
const SIZED = [
  { id: 'grover', title: 'Grover search', tags: ['algorithm', 'search'], min: 2, max: 5, def: 3, make: groverSize,
    description: 'Finds a hidden answer faster than checking every option.' },
  { id: 'qft', title: 'Quantum Fourier transform', tags: ['algorithm', 'phase'], min: 2, max: 5, def: 3, make: qftSize,
    description: 'Turns a number into a pattern of waves.' },
];

const FIXED = [
  { id: 'superposition', title: 'Superposition', tags: ['basics'], build: () => circuit(1, [g('H', 0)]),
    description: 'One Hadamard turns |0⟩ into an equal mix of |0⟩ and |1⟩.',
    note: 'Both outcomes have probability 0.5, and the Bloch vector points along +X.' },
  { id: 'bell', title: 'Bell pair (Φ+)', tags: ['basics', 'entanglement'], build: () => circuit(2, [g('H', 0)], [cnot(0, 1)]),
    description: 'H then CNOT entangles two qubits into (|00⟩ + |11⟩)/√2.',
    note: 'Only |00⟩ and |11⟩ appear. Step through: each qubit alone is a 50/50 coin, yet the two always agree.' },
  { id: 'ghz', title: 'GHZ state (3 qubits)', tags: ['entanglement'], build: () => circuit(3, [g('H', 0)], [cnot(0, 1)], [cnot(1, 2)]),
    description: 'Links three qubits so they all agree.',
    note: 'The final state is (|000⟩ + |111⟩)/√2. Watch the row readouts: every qubit becomes maximally mixed.' },
  { id: 'kickback', title: 'Phase kickback', tags: ['phase'], build: phaseKickback,
    description: 'A control qubit gets changed by the qubit it controls.',
    note: 'Row 0 ends in |1⟩ although it was only ever a control: the phase was kicked back onto it.' },
  { id: 'teleportation', title: 'Teleportation', tags: ['protocol', 'entanglement'], build: teleportation,
    description: 'Moves one qubit’s state onto another qubit far away.',
    note: 'Row 2 finishes with the Ry(1 rad) state that row 0 started with, whatever the other two rows read.' },
  { id: 'superdense', title: 'Superdense coding', tags: ['protocol', 'entanglement'], build: superdenseCoding,
    description: 'Sends two bits of information using only one qubit.',
    note: 'After decoding, the state is |11⟩ with probability 1: both bits arrive from one qubit.' },
  { id: 'dj-balanced', title: 'Deutsch–Jozsa (balanced)', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [cnot(0, 3)]),
    description: 'Tells a balanced rule from a constant one in a single check.',
    note: 'The input rows never all read 0: a balanced oracle gives P(000) = 0 on the input register.' },
  { id: 'dj-constant', title: 'Deutsch–Jozsa (constant)', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [g('X', 3)]),
    description: 'Recognises a constant rule in a single check.',
    note: 'The input rows return to |000⟩ with probability 1: constant oracle, interference restores the start.' },
  { id: 'bernstein-vazirani', title: 'Bernstein–Vazirani', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [cnot(0, 3), cnot(2, 3)]),
    description: 'Reads a hidden bit pattern in a single check.',
    note: 'The input rows read the secret (rows 0 and 2 are 1) with probability 1.' },
  // Order finding for N = 15, a = 7 with 3 count rows (the builder default of 8 needs 17 qubits).
  // r = 4 divides 2³, so the count register peaks exactly at x = 0, 2, 4, 6.
  { id: 'shor-15', title: 'Shor order finding (N = 15, a = 7)', tags: ['algorithm', 'number-theory'], build: () => shor(15, 7, { t: 3 }),
    description: 'Finds the pattern that lets you factor 15 into 3 and 5.',
    note: 'The count rows read x = 0, 2, 4, 6 with probability 1/4 each, so x/8 ≈ s/4. The default 8 count rows would need 17 qubits.' },
];

function sizeVariant(def, n) {
  const built = def.make(n);
  return Object.freeze({ numQubits: n, title: `${def.title} (${n} qubits)`, note: built.note, circuit: built.circuit });
}

function sizedEntry(def) {
  const sizes = [];
  for (let n = def.min; n <= def.max; n++) sizes.push(sizeVariant(def, n));
  const chosen = sizes.find((s) => s.numQubits === def.def);
  return Object.freeze({
    id: def.id, title: def.title, description: def.description, tags: Object.freeze([...def.tags]),
    note: chosen.note, numQubits: chosen.numQubits, circuit: chosen.circuit,
    sizes: Object.freeze(sizes),
  });
}

function fixedEntry(def) {
  const built = def.build();
  return Object.freeze({
    id: def.id, title: def.title, description: def.description, note: def.note,
    tags: Object.freeze([...def.tags]), numQubits: built.numQubits, circuit: built,
  });
}

export function exampleCatalog() {
  return [...SIZED.map(sizedEntry), ...FIXED.map(fixedEntry)];
}
