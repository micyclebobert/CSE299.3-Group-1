// =============================================================================
// test/algorithms/qft.test.js
// -----------------------------------------------------------------------------
// Mirrors src/algorithms/qft.js 1:1 per CONVENTIONS.md #224
//
// Verifies the QFT circuit builder against src/sim/analytic.js qftState(n, k)
// within 1e-12 (n <= 8).
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { qft } from '../../src/algorithms/qft.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { qftState } from '../../src/sim/analytic.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so evaluate() can resolve 'Cu1' and 'SWAP'.
import '../../src/_main.js';
import { mulberry32 } from '../helpers/mulberry32.js';

const TOL = 1e-12;

function approxEqual(a, b, tol = TOL) {
  ok(Math.abs(a - b) <= tol, `expected ${a} to be approx ${b} within ${tol}`);
}

function statesEqual(actual, expected, tol = TOL) {
  const size = expected.re.length;
  strictEqual(actual.size(), size);
  let normSq = 0;
  for (let i = 0; i < size; i++) {
    approxEqual(actual.getRe(i), expected.re[i], tol);
    approxEqual(actual.getIm(i), expected.im[i], tol);
    normSq += actual.getRe(i) ** 2 + actual.getIm(i) ** 2;
  }
  ok(Math.abs(normSq - 1.0) <= 1e-9, 'state must remain normalized');
}

/**
 * Build a circuit that prepares |k> (little-endian) then applies QFT(n).
 * X gates on the set bits of k share one column (disjoint rows).
 */
function qftOnK(n, k) {
  if (!Number.isInteger(n) || n < 1) {
    throw new TypeError(`qftOnK expects a positive integer n`);
  }
  if (!Number.isInteger(k) || k < 0 || k >= 1 << n) {
    throw new RangeError(`k must be in [0, ${1 << n})`);
  }
  const columns = [];
  const xGates = [];
  for (let q = 0; q < n; q++) {
    if ((k >>> q) & 1) {
      xGates.push(new Gate({ name: 'X', target: q }));
    }
  }
  if (xGates.length > 0) {
    columns.push(new GateColumn({ gates: xGates }));
  }
  const qfc = qft(n);
  for (let c = 0; c < qfc.columns.length; c++) {
    columns.push(qfc.columns[c]);
  }
  return new Circuit({ numQubits: n, columns });
}

function run(circuit) {
  const instructions = flattenCircuit(circuit);
  const schedule = scheduleColumns(instructions);
  return evaluate(schedule, circuit.numQubits);
}

// ---------------------------------------------------------------------------
// Circuit shape
// ---------------------------------------------------------------------------

test('qft(1) is a single Hadamard column', () => {
  const circuit = qft(1);
  strictEqual(circuit.numQubits, 1);
  strictEqual(circuit.columns.length, 1);
  strictEqual(circuit.columns[0].gates.length, 1);
  const gate = circuit.columns[0].gates[0];
  strictEqual(gate.name, 'H');
  strictEqual(gate.target, 0);
});

test('qft(2) matches analytic qftState(2, k) for every basis input', () => {
  // Behavioral check of the whole Cu1(pi/2) + SWAP column structure instead
  // of over-coupled assertions on exact column positions.
  for (let k = 0; k < 4; k++) {
    const state = run(qftOnK(2, k));
    statesEqual(state, qftState(2, k));
  }
});

test('qft column count matches n + n(n-1)/2 + floor(n/2)', () => {
  for (let n = 1; n <= 6; n++) {
    const expected = n + (n * (n - 1)) / 2 + Math.floor(n / 2);
    strictEqual(qft(n).columns.length, expected, `n=${n}`);
  }
});

test('qft throws on invalid n', () => {
  throws(() => qft(0), TypeError);
  throws(() => qft(-3), TypeError);
  throws(() => qft(2.5), TypeError);
  throws(() => qft('x'), TypeError);
});

// ---------------------------------------------------------------------------
// QFT|0> is the uniform superposition = qftState(n, 0)
// ---------------------------------------------------------------------------

test('QFT|0> equals qftState(n, 0) for n = 1..5', () => {
  for (let n = 1; n <= 5; n++) {
    const state = run(qft(n));
    statesEqual(state, qftState(n, 0));
    const norm = 1 / Math.sqrt(1 << n);
    for (let i = 0; i < 1 << n; i++) {
      approxEqual(state.getRe(i), norm);
      approxEqual(state.getIm(i), 0);
    }
  }
});

// ---------------------------------------------------------------------------
// QFT|k> matches analytic phase expectations
// ---------------------------------------------------------------------------

test('QFT|k> matches qftState(n, k) across basis inputs (n = 3)', () => {
  for (let k of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const state = run(qftOnK(3, k));
    statesEqual(state, qftState(3, k));
  }
});

test('QFT|k> matches qftState(n, k) for n = 4 and n = 5 (spot checks)', () => {
  const cases = [
    [4, 0],
    [4, 1],
    [4, 7],
    [4, 15],
    [5, 3],
    [5, 17],
    [5, 31],
  ];
  for (const [n, k] of cases) {
    const state = run(qftOnK(n, k));
    statesEqual(state, qftState(n, k));
  }
});

// ---------------------------------------------------------------------------
// StepTrace.verify against analytic expectation at the final step
// ---------------------------------------------------------------------------

test('StepTrace.verify confirms QFT|k> equals qftState(n, k) at final step', () => {
  for (let n of [1, 2, 3, 4]) {
    for (let k = 0; k < 1 << n; k++) {
      const circuit = qftOnK(n, k);
      const instructions = flattenCircuit(circuit);
      const schedule = scheduleColumns(instructions);
      const trace = new StepTrace(schedule, n);
      const finalStep = schedule.length;
      const result = trace.verify((step) => {
        if (step === finalStep) {
          return qftState(n, k);
        }
        return null;
      });
      ok(result.ok, `verify failed for n=${n} k=${k}: ${JSON.stringify(result.failures)}`);
    }
  }
});

test('qftOnK input validation', () => {
  throws(() => qftOnK(3, 8), RangeError);
  throws(() => qftOnK(3, -1), RangeError);
});

// ---------------------------------------------------------------------------
// Exact phases (closed form, independent of analytic.js) and QFT * QFT^-1 = I
// ---------------------------------------------------------------------------


function expectPhases(state, n, k) {
  const N = 1 << n;
  const amp = 1 / Math.sqrt(N);
  for (let j = 0; j < N; j++) {
    const phase = (2 * Math.PI * ((k * j) % N)) / N;
    approxEqual(state.getRe(j), amp * Math.cos(phase));
    approxEqual(state.getIm(j), amp * Math.sin(phase));
  }
}

for (let n = 1; n <= 8; n++) {
  test(`QFT n=${n}: exact phases exp(2 pi i k j / 2^n) / sqrt(2^n) for ${n <= 6 ? 'all' : 'seeded'} k`, () => {
    const N = 1 << n;
    const ks = [];
    if (n <= 6) {
      for (let k = 0; k < N; k++) ks.push(k);
    } else {
      const rng = mulberry32(n);
      ks.push(0, 1, N - 1, N >> 1);
      for (let i = 0; i < 12; i++) ks.push(Math.floor(rng() * N));
    }
    for (const k of ks) expectPhases(run(qftOnK(n, k)), n, k);
  });
}

function inverseQft(n) {
  const forward = qft(n);
  const columns = [];
  for (let c = forward.columns.length - 1; c >= 0; c--) {
    const gates = forward.columns[c].gates.map((g) => (g.name === 'Cu1'
      ? new Gate({ name: 'Cu1', target: g.target, controls: g.controls, thetaRad: -g.thetaRad })
      : g));
    columns.push(new GateColumn({ gates }));
  }
  return columns;
}

// Seeded entangled state-preparation columns (Ry/Rz layers plus a CNOT ladder).
function prepColumns(n, rng) {
  const columns = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let q = 0; q < n; q++) {
      columns.push(new GateColumn({ gates: [new Gate({ name: 'Ry', target: q, thetaRad: (rng() - 0.5) * 4 * Math.PI })] }));
      columns.push(new GateColumn({ gates: [new Gate({ name: 'Rz', target: q, thetaRad: (rng() - 0.5) * 4 * Math.PI })] }));
    }
    for (let q = 0; q + 1 < n; q++) {
      columns.push(new GateColumn({ gates: [new Gate({ name: 'CNOT', target: q + 1, controls: [{ row: q, on: true }] })] }));
    }
  }
  return columns;
}

test('inverse QFT of QFT|k> returns |k> exactly (n = 1..6)', () => {
  for (let n = 1; n <= 6; n++) {
    const N = 1 << n;
    for (const k of [0, 1, N - 1, N >> 1]) {
      const cols = [...qftOnK(n, k).columns, ...inverseQft(n)];
      const state = run(new Circuit({ numQubits: n, columns: cols }));
      approxEqual(state.probability(k), 1);
      approxEqual(state.getRe(k), 1);
      approxEqual(state.getIm(k), 0);
    }
  }
});

test('QFT then inverse QFT is the identity on seeded random states (n = 1..6)', () => {
  const rng = mulberry32(2024);
  for (let n = 1; n <= 6; n++) {
    for (let trial = 0; trial < 3; trial++) {
      const prep = prepColumns(n, rng);
      const reference = run(new Circuit({ numQubits: n, columns: prep }));
      const roundTrip = run(new Circuit({ numQubits: n, columns: [...prep, ...qft(n).columns, ...inverseQft(n)] }));
      for (let i = 0; i < 1 << n; i++) {
        approxEqual(roundTrip.getRe(i), reference.getRe(i));
        approxEqual(roundTrip.getIm(i), reference.getIm(i));
      }
    }
  }
});

test('QFT preserves the norm of seeded random states and is not the identity on them', () => {
  const rng = mulberry32(7);
  const n = 4;
  const prep = prepColumns(n, rng);
  const before = run(new Circuit({ numQubits: n, columns: prep }));
  const after = run(new Circuit({ numQubits: n, columns: [...prep, ...qft(n).columns] }));
  approxEqual(after.normSquared(), 1);
  let diff = 0;
  for (let i = 0; i < 1 << n; i++) diff += Math.abs(after.getRe(i) - before.getRe(i)) + Math.abs(after.getIm(i) - before.getIm(i));
  ok(diff > 1e-3);
});
