// =============================================================================
// test/gates/_basis.test.js
// -----------------------------------------------------------------------------
// Mirrors src/gates/_basis.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, deepEqual, throws } from 'assert';
import * as Basis from '../../src/gates/_basis.js';
import { Complex } from '../../src/core/Complex.js';
import { Matrix } from '../../src/core/Matrix.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/_Evaluator.js';

// Seed the GateRegistry so evaluate() can resolve 'I', 'X', 'H', 'CNOT'.
import '../../src/_main.js';

function approxEqual(a, b, tol = 1e-12) {
  ok(Math.abs(a - b) <= tol, `expected ${a} to be approx ${b} within ${tol}`);
}

function gateColumn(gates) {
  return new GateColumn({ gates });
}

function circuit(numQubits, columns) {
  return new Circuit({ numQubits, columns: columns.map(gateColumn) });
}

function run(circuit) {
  const instructions = flattenCircuit(circuit);
  const schedule = scheduleColumns(instructions);
  return evaluate(schedule, circuit.numQubits);
}

test('I flat tuple', () => {
  deepEqual(Basis.I, [1, 0, 0, 0, 0, 0, 1, 0]);
});

test('X flat tuple', () => {
  deepEqual(Basis.X, [0, 0, 1, 0, 1, 0, 0, 0]);
});

test('Y flat tuple', () => {
  deepEqual(Basis.Y, [0, 0, 0, -1, 0, 1, 0, 0]);
});

test('Z flat tuple', () => {
  deepEqual(Basis.Z, [1, 0, 0, 0, 0, 0, -1, 0]);
});

test('H flat tuple', () => {
  const inv = 1 / Math.sqrt(2);
  deepEqual(Basis.H, [inv, 0, inv, 0, inv, 0, -inv, 0]);
});

test('S flat tuple', () => {
  deepEqual(Basis.S, [1, 0, 0, 0, 0, 0, 0, 1]);
});

test('T flat tuple', () => {
  const inv = 1 / Math.sqrt(2);
  deepEqual(Basis.T, [1, 0, 0, 0, 0, 0, inv, inv]);
});

test('all basis matrices are unitary', () => {
  const mats = [Basis.I_MATRIX, Basis.X_MATRIX, Basis.Y_MATRIX, Basis.Z_MATRIX, Basis.H_MATRIX, Basis.S_MATRIX, Basis.T_MATRIX];
  for (const m of mats) {
    ok(Matrix.isUnitary(m), `${m} should be unitary`);
  }
});

test('matrixToFloat8 produces 8 elements for 2x2', () => {
  const out = Basis.matrixToFloat8(Basis.X_MATRIX);
  strictEqual(out.length, 8);
  deepEqual([...out], Basis.X);
});

test('X|0> = |1> through flatten/scheduleColumns/evaluate', () => {
  const state = run(circuit(1, [[new Gate({ name: 'X', target: 0 })]]));
  strictEqual(state.size(), 2);
  approxEqual(state.getRe(0), 0);
  approxEqual(state.getRe(1), 1);
  approxEqual(state.getIm(0), 0);
  approxEqual(state.getIm(1), 0);
});

test('H|0> = |+> through flatten/scheduleColumns/evaluate', () => {
  const state = run(circuit(1, [[new Gate({ name: 'H', target: 0 })]]));
  const inv = 1 / Math.sqrt(2);
  approxEqual(state.getRe(0), inv);
  approxEqual(state.getRe(1), inv);
  approxEqual(state.getIm(0), 0);
  approxEqual(state.getIm(1), 0);
});

test('I^2 = I through evaluate', () => {
  const state = run(circuit(1, [
    [new Gate({ name: 'I', target: 0 })],
    [new Gate({ name: 'I', target: 0 })],
  ]));
  approxEqual(state.getRe(0), 1);
  approxEqual(state.getRe(1), 0);
  approxEqual(state.getIm(0), 0);
  approxEqual(state.getIm(1), 0);
});

test('H^2 = I through evaluate', () => {
  const state = run(circuit(1, [
    [new Gate({ name: 'H', target: 0 })],
    [new Gate({ name: 'H', target: 0 })],
  ]));
  approxEqual(state.getRe(0), 1);
  approxEqual(state.getRe(1), 0);
  approxEqual(state.getIm(0), 0);
  approxEqual(state.getIm(1), 0);
});

test('untouched amplitudes stay bit-identical under CNOT(0->1)', () => {
  const before = run(circuit(2, [[new Gate({ name: 'H', target: 0 })]]));
  const after = run(circuit(2, [
    [new Gate({ name: 'H', target: 0 })],
    [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })],
  ]));
  // CNOT(0->1) only updates pairs whose control row 0 is 1 (pair {1, 3}).
  // Indices 0 and 2 have control = 0 and must remain bit-identical.
  ok(Object.is(after.getRe(0), before.getRe(0)), 're[0] must be bit-identical');
  ok(Object.is(after.getIm(0), before.getIm(0)), 'im[0] must be bit-identical');
  ok(Object.is(after.getRe(2), before.getRe(2)), 're[2] must be bit-identical');
  ok(Object.is(after.getIm(2), before.getIm(2)), 'im[2] must be bit-identical');
});

// ---- Unitarity and algebraic identities (2x2 matrices built from flat tuples) ----


function fromTuple(t) {
  return new Matrix([
    [new Complex(t[0], t[1]), new Complex(t[2], t[3])],
    [new Complex(t[4], t[5]), new Complex(t[6], t[7])],
  ]);
}

function matClose(a, b, tol = 1e-12) {
  const norm = Math.sqrt(a.sub(b).frobeniusNormSquared());
  ok(norm <= tol, `||A-B||_F = ${norm} > ${tol}`);
}

const FIXED = { I: Basis.I, X: Basis.X, Y: Basis.Y, Z: Basis.Z, H: Basis.H, S: Basis.S, T: Basis.T };
const M = Object.fromEntries(Object.entries(FIXED).map(([k, v]) => [k, fromTuple(v)]));

test('every fixed basis gate tuple is unitary (norm-based)', () => {
  for (const [name, m] of Object.entries(M)) {
    ok(Matrix.isUnitary(m), `${name} not unitary`);
  }
});

test('every exported matrix form equals its flat tuple', () => {
  const forms = { I: Basis.I_MATRIX, X: Basis.X_MATRIX, Y: Basis.Y_MATRIX, Z: Basis.Z_MATRIX, H: Basis.H_MATRIX, S: Basis.S_MATRIX, T: Basis.T_MATRIX };
  for (const [name, m] of Object.entries(forms)) {
    matClose(m, M[name]);
  }
});

test('squares of H, X, Y, Z equal identity', () => {
  for (const name of ['H', 'X', 'Y', 'Z']) {
    matClose(M[name].multiply(M[name]), Matrix.identity(2));
  }
});

test('HXH = Z and HZH = X', () => {
  matClose(M.H.multiply(M.X).multiply(M.H), M.Z);
  matClose(M.H.multiply(M.Z).multiply(M.H), M.X);
});

test('S^2 = Z and T^2 = S', () => {
  matClose(M.S.multiply(M.S), M.Z);
  matClose(M.T.multiply(M.T), M.S);
});

test('XY = iZ (Pauli algebra)', () => {
  matClose(M.X.multiply(M.Y), M.Z.scalar(new Complex(0, 1)));
});

test('S times its conjugate transpose is identity (no dedicated Sdg export)', () => {
  strictEqual(Basis.Sdg, undefined);
  matClose(M.S.multiply(M.S.conjugateTranspose()), Matrix.identity(2));
});

test('assertUnitaryMatrices throws on a non-unitary definition and accepts unitary ones', () => {
  const bad = new Matrix([
    [new Complex(1), new Complex(1)],
    [new Complex(0), new Complex(1)],
  ]);
  throws(() => Basis.assertUnitaryMatrices([bad]), /not unitary/);
  const slightlyOff = new Matrix([
    [new Complex(1 + 5e-8), new Complex(0)],
    [new Complex(0), new Complex(1)],
  ]);
  throws(() => Basis.assertUnitaryMatrices([slightlyOff]), /not unitary/);
  Basis.assertUnitaryMatrices([M.H, M.T]);
});
