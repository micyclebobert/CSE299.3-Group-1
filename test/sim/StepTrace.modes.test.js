// =============================================================================
// test/sim/StepTrace.modes.test.js
// -----------------------------------------------------------------------------
// Dense (n <= 12) versus Ephemeral (n > 12) StepTrace on identical seeded random
// circuits. The ephemeral run uses the same circuit widened by one idle top row
// (n = 13), so its first 2^12 amplitudes must equal the dense run and the upper
// half must stay exactly zero.
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { randomCircuit } from '../helpers/randomCircuit.js';
import { mulberry32 } from '../helpers/mulberry32.js';
import '../../src/_main.js';

const DENSE_N = 12;
const SEEDS = [11, 12, 13, 14, 15, 16];
const TOL = 1e-12;

const scheduleOf = (circuit) => scheduleColumns(flattenCircuit(circuit));

function pair(seed) {
  const circuit = randomCircuit(mulberry32(seed), { numQubits: DENSE_N, columns: 5, maxPerColumn: 4, subcircuits: seed % 2 === 0 });
  const wide = circuit.withRows(DENSE_N + 1);
  return {
    circuit,
    dense: new StepTrace(scheduleOf(circuit), DENSE_N),
    ephemeral: new StepTrace(scheduleOf(wide), DENSE_N + 1),
  };
}

function assertSameState(dense, ephemeral, label) {
  const a = dense.currentState;
  const b = ephemeral.currentState;
  for (let i = 0; i < 1 << DENSE_N; i++) {
    if (Math.abs(a.getRe(i) - b.getRe(i)) > TOL || Math.abs(a.getIm(i) - b.getIm(i)) > TOL) {
      ok(false, `${label}: amplitude ${i} differs dense=(${a.getRe(i)}, ${a.getIm(i)}) ephemeral=(${b.getRe(i)}, ${b.getIm(i)})`);
    }
  }
  for (let i = 1 << DENSE_N; i < 1 << (DENSE_N + 1); i++) {
    if (b.getRe(i) !== 0 || b.getIm(i) !== 0) ok(false, `${label}: idle-row amplitude ${i} is not exactly zero`);
  }
}

test('modes are selected by qubit count: dense at 12, ephemeral at 13, snapshots only in dense', () => {
  const { dense, ephemeral } = pair(SEEDS[0]);
  strictEqual(dense.mode, 'dense');
  strictEqual(ephemeral.mode, 'ephemeral');
  strictEqual(dense.hasSnapshots(), true);
  strictEqual(ephemeral.hasSnapshots(), false);
  strictEqual(dense.size, 1 << DENSE_N);
  strictEqual(ephemeral.size, 1 << (DENSE_N + 1));
  strictEqual(ephemeral.getSnapshot(0), null);
  strictEqual(ephemeral.getChangedSteps().length, 0);
});

test('StepTrace(25) throws the hard-cap error before allocating', () => {
  throws(() => new StepTrace([], 25), /exceeds hard cap 24/);
});

test('dense and ephemeral agree at every seek(k), forward then backward', () => {
  for (const seed of SEEDS) {
    const { dense, ephemeral } = pair(seed);
    const length = dense.scheduleLength;
    strictEqual(ephemeral.scheduleLength, length);
    const order = [];
    for (let k = 0; k <= length; k++) order.push(k);
    for (let k = length; k >= 0; k--) order.push(k);
    for (const k of order) {
      dense.seek(k);
      ephemeral.seek(k);
      strictEqual(dense.step, k);
      strictEqual(ephemeral.step, k);
      assertSameState(dense, ephemeral, `seed ${seed} seek(${k})`);
    }
  }
});

test('final state of both modes equals the one-shot Evaluator', () => {
  for (const seed of SEEDS) {
    const { circuit, dense, ephemeral } = pair(seed);
    dense.seek(dense.scheduleLength);
    ephemeral.seek(ephemeral.scheduleLength);
    const reference = evaluate(scheduleOf(circuit), DENSE_N);
    for (let i = 0; i < 1 << DENSE_N; i++) {
      ok(Math.abs(dense.currentState.getRe(i) - reference.getRe(i)) <= TOL, `seed ${seed} re ${i}`);
      ok(Math.abs(dense.currentState.getIm(i) - reference.getIm(i)) <= TOL, `seed ${seed} im ${i}`);
    }
    assertSameState(dense, ephemeral, `seed ${seed} final`);
  }
});

test('seek clamps above the schedule length in both modes and rejects bad input', () => {
  const { dense, ephemeral } = pair(SEEDS[1]);
  for (const trace of [dense, ephemeral]) {
    trace.seek(1_000_000);
    strictEqual(trace.step, trace.scheduleLength);
    trace.seek(trace.scheduleLength + 1);
    strictEqual(trace.step, trace.scheduleLength);
    trace.seek(0);
    strictEqual(trace.step, 0);
    throws(() => trace.seek(-1), /non-negative integer/);
    throws(() => trace.seek(0.5), /non-negative integer/);
    trace.seek(trace.scheduleLength);
    throws(() => trace.next(), /already at final step/);
  }
});

test('findStepWhere returns the same first matching step in both modes and matches a seek scan', () => {
  for (const seed of SEEDS) {
    const { dense, ephemeral } = pair(seed);
    const tests = [
      (re, im, step) => step === 2,
      (re) => re[0] < 0.999999,
      (re, im) => re[0] * re[0] + im[0] * im[0] < 0.5,
      () => false,
    ];
    for (const predicate of tests) {
      let expected = -1;
      for (let k = 0; k <= dense.scheduleLength && expected === -1; k++) {
        dense.seek(k);
        if (predicate(
          Float64Array.from({ length: 1 << DENSE_N }, (_, i) => dense.currentState.getRe(i)),
          Float64Array.from({ length: 1 << DENSE_N }, (_, i) => dense.currentState.getIm(i)),
          k,
        )) expected = k;
      }
      strictEqual(dense.findStepWhere(predicate), expected, `seed ${seed} dense`);
      strictEqual(ephemeral.findStepWhere(predicate), expected, `seed ${seed} ephemeral`);
    }
  }
});

test('reset and findStepWhere reuse the same working buffers (no reallocation) in both modes', () => {
  const { dense, ephemeral } = pair(SEEDS[2]);
  for (const trace of [dense, ephemeral]) {
    const seen = [];
    const capture = (re, im) => { seen.push(re, im); return false; };
    trace.findStepWhere(capture);
    trace.seek(trace.scheduleLength);
    trace.reset();
    trace.findStepWhere(capture);
    trace.seek(1);
    trace.reset();
    trace.findStepWhere(capture);
    ok(seen.length >= 6);
    for (let i = 2; i < seen.length; i++) ok(seen[i] === seen[i % 2], 'buffer identity changed across reset');
    strictEqual(trace.step, trace.scheduleLength);
    trace.reset();
    strictEqual(trace.step, 0);
    strictEqual(trace.currentState.getRe(0), 1);
    strictEqual(trace.currentState.normSquared(), 1);
  }
});

test('getSnapshot returns defensive copies per step; out-of-range and ephemeral give null', () => {
  const { dense, ephemeral } = pair(SEEDS[3]);
  const length = dense.scheduleLength;
  const states = [];
  for (let k = 0; k <= length; k++) {
    dense.seek(k);
    states.push(Array.from({ length: 1 << DENSE_N }, (_, i) => [dense.currentState.getRe(i), dense.currentState.getIm(i)]));
  }
  for (let k = 0; k <= length; k++) {
    const snap = dense.getSnapshot(k);
    strictEqual(snap.re.length, 1 << DENSE_N);
    for (let i = 0; i < snap.re.length; i++) {
      strictEqual(snap.re[i], states[k][i][0]);
      strictEqual(snap.im[i], states[k][i][1]);
    }
  }
  const snap = dense.getSnapshot(0);
  snap.re[0] = 99;
  strictEqual(dense.getSnapshot(0).re[0], 1);
  strictEqual(dense.getSnapshot(length + 1), null);
  strictEqual(dense.getSnapshot(-1), null);
  strictEqual(dense.getSnapshot(0.5), null);
  strictEqual(ephemeral.getSnapshot(0), null);
  for (const s of dense.getChangedSteps()) ok(s >= 1 && s <= length);
});

test('filledSnapshots grows as the dense trace is visited and is 0 when ephemeral', () => {
  const { dense, ephemeral } = pair(11);
  const before = dense.filledSnapshots;
  dense.seek(dense.scheduleLength);
  ok(dense.filledSnapshots >= before);
  strictEqual(dense.filledSnapshots, dense.scheduleLength + 1);
  strictEqual(ephemeral.filledSnapshots, 0);
});
