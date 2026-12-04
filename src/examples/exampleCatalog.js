// =============================================================================
// src/examples/exampleCatalog.js
// -----------------------------------------------------------------------------
// Catalog of ready-made example circuits for the Examples gallery and the
// Welcome tab. Algorithm circuits come from src/algorithms/* builders; the small
// ones are hand-built. Imported only by main.js and injected into the UI.
//
// Each example: { id, title, description, note, tags, numQubits, circuit }.
// `note` is the short "What to look for" text shown in the Details summary card.
// Little-endian: row 0 is the least significant bit of a basis label.
//
// Layering: imports circuit/ and algorithms/ only. DOM-free.
// A small Shor circuit is intentionally absent: shor(15, 7) needs 17 qubits.
// =============================================================================

import { Gate, GateColumn } from '../circuit/GateColumn.js';
import { Circuit } from '../circuit/Circuit.js';
import { deutschJozsa } from '../algorithms/dj.js';
import { grover } from '../algorithms/grover.js';
import { qft } from '../algorithms/qft.js';

const g = (name, target, options = {}) => new Gate({ name, target, ...options });
const ctl = (...rows) => rows.map((row) => ({ row, on: true }));
const cnot = (control, target) => g('CNOT', target, { controls: ctl(control) });
const cz = (control, target) => g('CZ', target, { controls: ctl(control) });
const ccz = (a, b, target) => [g('H', target), g('Toffoli', target, { controls: ctl(a, b) }), g('H', target)];
// One column per list of gates; gates in a column must act on distinct rows.
const circuit = (numQubits, ...columns) => new Circuit({ numQubits, columns: columns.map((gates) => new GateColumn({ gates })) });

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

function groverCircuit(n, oracle, diffusion, iterations) {
  return grover(n, oracle, diffusion, iterations);
}

function diffusion(n, phaseFlip) {
  const rows = Array.from({ length: n }, (_, q) => q);
  const wrap = (name) => rows.map((q) => g(name, q));
  return [...wrap('H'), ...wrap('X'), ...phaseFlip, ...wrap('X'), ...wrap('H')];
}

function qftOfFive() {
  const base = qft(3);
  return new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [g('X', 0), g('X', 2)] }), ...base.columns] });
}

const DEFINITIONS = [
  { id: 'superposition', title: 'Superposition', tags: ['basics'], build: () => circuit(1, [g('H', 0)]),
    description: 'One Hadamard turns |0⟩ into an equal mix of |0⟩ and |1⟩.',
    note: 'Both outcomes have probability 0.5, and the Bloch vector points along +X.' },
  { id: 'bell', title: 'Bell pair (Φ+)', tags: ['basics', 'entanglement'], build: () => circuit(2, [g('H', 0)], [cnot(0, 1)]),
    description: 'H then CNOT entangles two qubits into (|00⟩ + |11⟩)/√2.',
    note: 'Only |00⟩ and |11⟩ appear. Step through: each qubit alone is a 50/50 coin, yet the two always agree.' },
  { id: 'ghz', title: 'GHZ state (3 qubits)', tags: ['entanglement'], build: () => circuit(3, [g('H', 0)], [cnot(0, 1)], [cnot(1, 2)]),
    description: 'A CNOT chain spreads one superposition over three qubits.',
    note: 'The final state is (|000⟩ + |111⟩)/√2. Watch the row readouts: every qubit becomes maximally mixed.' },
  { id: 'kickback', title: 'Phase kickback', tags: ['phase'], build: phaseKickback,
    description: 'A controlled-Z flips the control’s phase while the target stays put.',
    note: 'Row 0 ends in |1⟩ although it was only ever a control: the phase was kicked back onto it.' },
  { id: 'teleportation', title: 'Teleportation', tags: ['protocol', 'entanglement'], build: teleportation,
    description: 'Moves the state of row 0 onto row 2 using a Bell pair and controlled corrections.',
    note: 'Row 2 finishes with the Ry(1 rad) state that row 0 started with, whatever the other two rows read.' },
  { id: 'superdense', title: 'Superdense coding', tags: ['protocol', 'entanglement'], build: superdenseCoding,
    description: 'Sends two classical bits by transmitting one entangled qubit (message 11).',
    note: 'After decoding, the state is |11⟩ with probability 1: both bits arrive from one qubit.' },
  { id: 'dj-balanced', title: 'Deutsch–Jozsa (balanced)', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [cnot(0, 3)]),
    description: 'Decides in one query that f(x) = x0 is balanced (n = 3).',
    note: 'The input rows never all read 0: a balanced oracle gives P(000) = 0 on the input register.' },
  { id: 'dj-constant', title: 'Deutsch–Jozsa (constant)', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [g('X', 3)]),
    description: 'Decides in one query that f(x) = 1 is constant (n = 3).',
    note: 'The input rows return to |000⟩ with probability 1: constant oracle, interference restores the start.' },
  { id: 'bernstein-vazirani', title: 'Bernstein–Vazirani', tags: ['algorithm', 'oracle'], build: () => deutschJozsa(3, [cnot(0, 3), cnot(2, 3)]),
    description: 'Reads the hidden string s = 101 with a single oracle query.',
    note: 'The input rows read the secret (rows 0 and 2 are 1) with probability 1.' },
  { id: 'grover-2', title: 'Grover search (2 qubits)', tags: ['algorithm', 'search'], build: () => groverCircuit(2, [cz(0, 1)], diffusion(2, [cz(0, 1)]), 1),
    description: 'One Grover iteration finds the marked state |11⟩ among 4.',
    note: 'After one iteration P(|11⟩) = 1. Step through the oracle and diffusion to see amplitude move to the marked state.' },
  { id: 'grover-3', title: 'Grover search (3 qubits)', tags: ['algorithm', 'search'], build: () => groverCircuit(3, ccz(0, 1, 2), diffusion(3, ccz(0, 1, 2)), 2),
    description: 'Two iterations amplify the marked state |111⟩ among 8.',
    note: 'P(|111⟩) climbs to about 0.945 after two iterations; a third would overshoot.' },
  { id: 'qft-3', title: 'Quantum Fourier transform (3 qubits)', tags: ['algorithm', 'phase'], build: qftOfFive,
    description: 'QFT of the basis state |5⟩: equal magnitudes, evenly rotating phases.',
    note: 'All eight outcomes have probability 1/8; the information sits in the phase pattern of the amplitudes.' },
];

export function exampleCatalog() {
  return DEFINITIONS.map(({ build, ...meta }) => {
    const built = build();
    return Object.freeze({ ...meta, tags: Object.freeze([...meta.tags]), numQubits: built.numQubits, circuit: built });
  });
}
