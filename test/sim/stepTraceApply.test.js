// =============================================================================
// test/sim/stepTraceApply.test.js
// -----------------------------------------------------------------------------
// Mirrors src/sim/stepTraceApply.js 1:1 per CONVENTIONS.md #224
// Column application: H then CNOT on 2 qubits.
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { applyColumn } from '../../src/sim/stepTraceApply.js';
import { flattenCircuit } from '../../src/circuit/Flatten.js';
import { scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so applyColumn can resolve gate IDs.
import '../../src/main.js';

const INV_SQRT2 = 1 / Math.sqrt(2);

function approx(a, b, tol = 1e-12) {
  ok(Math.abs(a - b) <= tol, `expected ${a} to be approx ${b} within ${tol}`);
}

function bellSchedule(n = 2) {
  const columns = [
    new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
    new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
  ];
  const circuit = new Circuit({ numQubits: n, columns });
  const instructions = flattenCircuit(circuit);
  return scheduleColumns(instructions);
}

test('applyColumn H then CNOT builds the Bell state on 2 qubits', () => {
  const schedule = bellSchedule(2);
  const n = 2;
  const size = 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1.0;

  applyColumn(re, im, n, schedule[0]);
  strictEqual(re[0], INV_SQRT2);
  strictEqual(re[1], INV_SQRT2);
  strictEqual(re[2], 0);
  strictEqual(re[3], 0);
  strictEqual(im[0], 0);
  strictEqual(im[1], 0);
  strictEqual(im[2], 0);
  strictEqual(im[3], 0);

  applyColumn(re, im, n, schedule[1]);
  approx(re[0], INV_SQRT2);
  approx(re[3], INV_SQRT2);
  strictEqual(re[1], 0);
  strictEqual(re[2], 0);
  strictEqual(im[0], 0);
  strictEqual(im[1], 0);
  strictEqual(im[2], 0);
  strictEqual(im[3], 0);
});

test('applyColumn unknown gate throws', () => {
  const n = 2;
  const size = 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1.0;

  const badColumn = { instructions: [{ gateId: 'NoSuchGate', target: 0, controls: [] }] };
  throws(() => applyColumn(re, im, n, badColumn), Error);
});

test('applyColumn CNOT with wrong control count throws', () => {
  const re = new Float64Array(4);
  const im = new Float64Array(4);
  re[0] = 1.0;
  const badColumn = {
    instructions: [{ gateId: 'CNOT', target: 1, controls: [] }],
  };
  throws(() => applyColumn(re, im, 2, badColumn), Error);
});

test('applyColumn SWAP with controls throws (matches Evaluator dispatch)', () => {
  const re = new Float64Array(4);
  const im = new Float64Array(4);
  re[0] = 1.0;
  const badColumn = {
    instructions: [{ gateId: 'SWAP', target: 0, target2: 1, controls: [{ row: 1, on: true }] }],
  };
  throws(() => applyColumn(re, im, 2, badColumn), Error);
});

test('applyColumn honors anti-controls for CNOT, CZ and Toffoli', () => {
  const cnot = new Float64Array(4);
  cnot[0] = 1;
  applyColumn(cnot, new Float64Array(4), 2, {
    instructions: [{ gateId: 'CNOT', target: 1, controls: [{ row: 0, on: false }] }],
  });
  strictEqual(cnot[2], 1);
  strictEqual(cnot[0], 0);

  const cz = new Float64Array(4);
  cz[2] = 1;
  applyColumn(cz, new Float64Array(4), 2, {
    instructions: [{ gateId: 'CZ', target: 1, controls: [{ row: 0, on: false }] }],
  });
  strictEqual(cz[2], -1);

  const tof = new Float64Array(8);
  tof[0] = 1;
  applyColumn(tof, new Float64Array(8), 3, {
    instructions: [{ gateId: 'Toffoli', target: 2, controls: [{ row: 0, on: false }, { row: 1, on: false }] }],
  });
  strictEqual(tof[4], 1);
  strictEqual(tof[0], 0);
});

test('applyColumn rejects out-of-range rows instead of producing NaN', () => {
  const re = new Float64Array(4);
  re[0] = 1;
  const im = new Float64Array(4);
  throws(() => applyColumn(re, im, 2, { instructions: [{ gateId: 'H', target: 3, controls: [] }] }), RangeError);
  throws(() => applyColumn(re, im, 2, { instructions: [{ gateId: 'CNOT', target: 0, controls: [{ row: 4, on: false }] }] }), RangeError);
  ok(Array.from(re).every((v) => !Number.isNaN(v)));
});
