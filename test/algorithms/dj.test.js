// test/algorithms/dj.test.js
// -----------------------------------------------------------------------------
// Mirrors src/algorithms/dj.js 1:1 per CONVENTIONS.md #224
// Verifies the Deutsch–Jozsa circuit builder: validation, circuit shape, and
// algorithmic behavior (constant vs balanced oracle) against theory.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { deutschJozsa } from '../../src/algorithms/dj.js';
import { flattenCircuit } from '../../src/circuit/Flatten.js';
import { scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/Evaluator.js';
import { Gate } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so evaluate() can resolve gate IDs.
import '../../src/main.js';

const TOL = 1e-12;

function approx(a, b, tol = TOL) {
  ok(Math.abs(a - b) <= tol, `expected ${a} to be approx ${b} within ${tol}`);
}

function run(circuit) {
  const instructions = flattenCircuit(circuit);
  const schedule = scheduleColumns(instructions);
  return evaluate(schedule, circuit.numQubits);
}

// ---- Oracle builders parameterized by n (ancilla is row n) ------------------

// Constant oracle f(x) = 0: identity (no oracle gates).
function constantZeroGates() {
  return [];
}

// Constant oracle f(x) = 1: X on ancilla row n.
function constantOneGates(n) {
  return [new Gate({ name: 'X', target: n })];
}

// Balanced oracle f(x) = x_0: CNOT(control=input row 0, target=ancilla row n).
function balancedGates(n) {
  return [new Gate({ name: 'CNOT', target: n, controls: [{ row: 0, on: true }] })];
}

// ---- Validation ------------------------------------------------------------

test('deutschJozsa throws on invalid n', () => {
  throws(() => deutschJozsa(0, []), TypeError);
  throws(() => deutschJozsa(-1, []), TypeError);
  throws(() => deutschJozsa(2.5, []), TypeError);
  throws(() => deutschJozsa('x', []), TypeError);
});

test('deutschJozsa throws on invalid oracleGates', () => {
  throws(() => deutschJozsa(1, null), TypeError);
  throws(() => deutschJozsa(1, [null]), TypeError);
});

// ---- Circuit shape ---------------------------------------------------------

test('deutschJozsa returns a Circuit with numQubits = n + 1', () => {
  for (const n of [1, 2, 3]) {
    const circuit = deutschJozsa(n, constantZeroGates());
    ok(circuit instanceof Circuit);
    strictEqual(circuit.numQubits, n + 1);
  }
});

test('deutschJozsa ancilla is row n', () => {
  for (const n of [1, 2, 3]) {
    const circuit = deutschJozsa(n, constantOneGates(n));
    const ancillaCol = circuit.columns[1];
    strictEqual(ancillaCol.gates.length, 1);
    strictEqual(ancillaCol.gates[0].name, 'X');
    strictEqual(ancillaCol.gates[0].target, n);
  }
});

test('deutschJozsa column structure for n=1', () => {
  const circuit = deutschJozsa(1, balancedGates(1));
  // columns: [H(0)], [X(1)], [H(1)], [CNOT], [H(0)]
  strictEqual(circuit.columns.length, 5);

  const c0 = circuit.columns[0];
  strictEqual(c0.gates.length, 1);
  strictEqual(c0.gates[0].name, 'H');
  strictEqual(c0.gates[0].target, 0);

  const c1 = circuit.columns[1];
  strictEqual(c1.gates.length, 1);
  strictEqual(c1.gates[0].name, 'X');
  strictEqual(c1.gates[0].target, 1);

  const c2 = circuit.columns[2];
  strictEqual(c2.gates.length, 1);
  strictEqual(c2.gates[0].name, 'H');
  strictEqual(c2.gates[0].target, 1);

  const c3 = circuit.columns[3];
  strictEqual(c3.gates.length, 1);
  strictEqual(c3.gates[0].name, 'CNOT');
  strictEqual(c3.gates[0].target, 1);
  strictEqual(c3.gates[0].controls[0].row, 0);
  strictEqual(c3.gates[0].controls[0].on, true);

  const c4 = circuit.columns[4];
  strictEqual(c4.gates.length, 1);
  strictEqual(c4.gates[0].name, 'H');
  strictEqual(c4.gates[0].target, 0);
});

test('deutschJozsa constant oracle column 3 is empty', () => {
  for (const n of [1, 2, 3]) {
    const circuit = deutschJozsa(n, constantZeroGates());
    strictEqual(circuit.columns.length, 5);
    strictEqual(circuit.columns[3].gates.length, 0);
  }
});

// ---- Algorithm behavior ----------------------------------------------------

function inputAllZerosProbability(state, n) {
  // Little-endian: all input qubits |0> means bits 0..n-1 are 0.
  // Ancilla (row n) may be 0 or 1, so sum indices 0 and 2^n.
  return state.probability(0) + state.probability(1 << n);
}

for (const n of [1, 2, 3]) {
  test(`DJ n=${n} constant oracle f=0: input qubits measure |0...0>`, () => {
    const circuit = deutschJozsa(n, constantZeroGates());
    const state = run(circuit);
    approx(inputAllZerosProbability(state, n), 1.0);
    ok(Math.abs(state.normSquared() - 1.0) <= 1e-9);
  });

  test(`DJ n=${n} constant oracle f=1: input qubits measure |0...0>`, () => {
    const circuit = deutschJozsa(n, constantOneGates(n));
    const state = run(circuit);
    approx(inputAllZerosProbability(state, n), 1.0);
    ok(Math.abs(state.normSquared() - 1.0) <= 1e-9);
  });

  test(`DJ n=${n} balanced oracle f=x_0: input qubits do NOT measure |0...0>`, () => {
    const circuit = deutschJozsa(n, balancedGates(n));
    const state = run(circuit);
    approx(inputAllZerosProbability(state, n), 0.0);
    ok(Math.abs(state.normSquared() - 1.0) <= 1e-9);
  });
}

// ---- Determinism -----------------------------------------------------------

test('evaluate is bit-deterministic across repeated DJ runs', () => {
  const circuit = deutschJozsa(1, balancedGates(1));
  const instructions = flattenCircuit(circuit);
  const schedule = scheduleColumns(instructions);
  const a = evaluate(schedule, circuit.numQubits);
  const b = evaluate(schedule, circuit.numQubits);
  const size = 1 << circuit.numQubits;
  const ra = a.getRawRe();
  const ia = a.getRawIm();
  const rb = b.getRawRe();
  const ib = b.getRawIm();
  for (let i = 0; i < size; i++) {
    ok(Object.is(ra[i], rb[i]), `re[${i}] not bit-identical across runs`);
    ok(Object.is(ia[i], ib[i]), `im[${i}] not bit-identical across runs`);
  }
});

// ---- Multi-gate oracles on the ancilla (B4: gates sharing a row) -----------

function cnotFrom(row, n) {
  return new Gate({ name: 'CNOT', target: n, controls: [{ row, on: true }] });
}

function parityGates(n, subset) {
  return subset.map((row) => cnotFrom(row, n));
}

function range(n) {
  return Array.from({ length: n }, (_, i) => i);
}

test('deutschJozsa places each oracle gate in its own column (no row-disjointness throw)', () => {
  const n = 2;
  const circuit = deutschJozsa(n, parityGates(n, [0, 1]));
  strictEqual(circuit.columns.length, 6);
  strictEqual(circuit.columns[3].gates[0].controls[0].row, 0);
  strictEqual(circuit.columns[4].gates[0].controls[0].row, 1);
});

for (let n = 1; n <= 5; n++) {
  const balancedCases = [
    ['single CNOT from x_0', parityGates(n, [0]), 0],
    ['single CNOT from x_{n-1}', parityGates(n, [n - 1]), 0],
    ['parity of all inputs', parityGates(n, range(n)), 0],
    ['CNOT from x_0 then ancilla X (f = ~x_0)', [cnotFrom(0, n), new Gate({ name: 'X', target: n })], 0],
    ['X-conjugated control (f = ~x_0)', [new Gate({ name: 'X', target: 0 }), cnotFrom(0, n), new Gate({ name: 'X', target: 0 })], 0],
  ];
  if (n >= 2) {
    balancedCases.push(['parity of {0,1}', parityGates(n, [0, 1]), 0]);
  }
  if (n >= 3) {
    balancedCases.push(['parity of {0,2}', parityGates(n, [0, 2]), 0]);
    balancedCases.push([
      'parity of {1,2} with X conjugation on x_1',
      [new Gate({ name: 'X', target: 1 }), cnotFrom(1, n), new Gate({ name: 'X', target: 1 }), cnotFrom(2, n)],
      0,
    ]);
  }

  for (const [label, gates] of balancedCases) {
    test(`DJ n=${n} balanced oracle (${label}): P(all inputs 0) = 0`, () => {
      const state = run(deutschJozsa(n, gates));
      approx(inputAllZerosProbability(state, n), 0.0);
      ok(Math.abs(state.normSquared() - 1.0) <= 1e-12);
    });
  }

  test(`DJ n=${n} constant f=1 built from two ancilla X gates cancels to f=0 and from three gives f=1`, () => {
    const two = [new Gate({ name: 'X', target: n }), new Gate({ name: 'X', target: n })];
    const three = [...two, new Gate({ name: 'X', target: n })];
    approx(inputAllZerosProbability(run(deutschJozsa(n, two)), n), 1.0);
    approx(inputAllZerosProbability(run(deutschJozsa(n, three)), n), 1.0);
  });
}

test('DJ balanced parity oracle yields the Fourier-dual basis state of the subset', () => {
  // f(x) = x_0 xor x_2 -> input register ends in |x> with x = 101 (bits 0 and 2 set).
  const n = 3;
  const state = run(deutschJozsa(n, parityGates(n, [0, 2])));
  const expectedIndex = 0b101;
  approx(state.probability(expectedIndex) + state.probability(expectedIndex | (1 << n)), 1.0);
});
