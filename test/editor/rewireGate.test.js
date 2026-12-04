import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Gate } from '../../src/circuit/GateColumn.js';
import { rewireGate } from '../../src/editor/rewireGate.js';
import '../../src/_main.js';

const cz = { name: 'CZ', controls: 1 };
const swap = { name: 'SWAP', controls: 0, target2: true };

test('rewireGate keeps a distant control row and anti-control polarity', () => {
  const old = new Gate({ name: 'CNOT', target: 2, controls: [{ row: 0, on: false }] });
  const gate = rewireGate(old, cz, new Set());
  strictEqual(gate.target, 2);
  deepStrictEqual(gate.controls, [{ row: 0, on: false }]);
});

test('rewireGate keeps target2 between two-target gates and returns null on mismatch', () => {
  const old = new Gate({ name: 'SWAP', target: 0, target2: 2 });
  strictEqual(rewireGate(old, swap, new Set()).target2, 2);
  strictEqual(rewireGate(old, cz, new Set()).controls[0].row, 2, 'target2 becomes the control');
  strictEqual(rewireGate(old, { name: 'H', controls: 0 }, new Set()), null);
  strictEqual(rewireGate(old, swap, new Set([2])), null);
});

test('rewireGate keeps a rotation angle when the new gate is parameterized', () => {
  const old = new Gate({ name: 'Rx', target: 1, thetaRad: 1.25 });
  strictEqual(rewireGate(old, { name: 'Ry', controls: 0, parameterized: true, defaultTheta: 0.5 }, new Set()).thetaRad, 1.25);
});
