import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { describeGate } from '../../../src/ui/details/_gateWords.js';

const info = { CNOT: { fullName: 'Controlled-NOT' }, Rx: { fullName: 'Rotation about X' } };

test('plain gate, controls and anti-controls', () => {
  strictEqual(describeGate({ name: 'H', target: 1, controls: [] }, info), 'H on row 1');
  strictEqual(describeGate({ name: 'CNOT', target: 2, controls: [{ row: 0, on: true }] }, info), 'Controlled-NOT on row 2, controlled by row 0');
  const mixed = describeGate({ name: 'X', target: 3, controls: [{ row: 0, on: true }, { row: 1, on: false }] }, info);
  strictEqual(mixed, 'X on row 3, controlled by row 0 and anti-controlled by row 1');
  strictEqual(describeGate({ name: 'X', target: 3, controls: [{ row: 1, on: false }] }, null), 'X on row 3, anti-controlled by row 1');
});

test('parameter, second target and subcircuit', () => {
  ok(describeGate({ name: 'Rx', target: 0, thetaRad: Math.PI / 2, controls: [] }, info).endsWith('θ = π/2'));
  strictEqual(describeGate({ name: 'SWAP', target: 0, target2: 2, controls: [] }, info), 'SWAP on row 0 and row 2');
  strictEqual(describeGate({ subcircuit: 'Oracle', target: 1, rows: [1, 2, 3], controls: [] }, info), 'Subcircuit "Oracle" on rows 1–3');
});
