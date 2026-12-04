// test/inspector/StepReadouts.test.js
// Mirrors src/inspector/StepReadouts.js 1:1 per CONVENTIONS.md #224

import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { StepReadouts } from '../../src/inspector/StepReadouts.js';
import { Bloch } from '../../src/inspector/Bloch.js';
import { Purity } from '../../src/inspector/Purity.js';

const TOL = 1e-12;
const R = 1 / Math.sqrt(2);

function state(re, n) {
  const size = 1 << n;
  const im = new Float64Array(size);
  return { re: Float64Array.from(re), im, n, size };
}

function view(s) {
  return {
    numQubits: () => s.n,
    size: () => s.size,
    getRe: (i) => s.re[i],
    getIm: (i) => s.im[i],
  };
}

// Dense mock: one snapshot per step.
function denseTrace(states, step = 0) {
  const n = states[0].n;
  return {
    numQubits: n,
    scheduleLength: states.length - 1,
    step,
    hasSnapshots: () => true,
    getSnapshot: (s) => (states[s] ? { re: new Float64Array(states[s].re), im: new Float64Array(states[s].im) } : null),
    currentState: view(states[step]),
  };
}

function ephemeralTrace(s, scheduleLength, step) {
  return { numQubits: s.n, scheduleLength, step, hasSnapshots: () => false, getSnapshot: () => null, currentState: view(s) };
}

const near = (a, b) => ok(Math.abs(a - b) < TOL, `${a} != ${b}`);

test('|0>: P(1)=0, Bloch +z, zero entropy', () => {
  const r = new StepReadouts(denseTrace([state([1, 0], 1)])).readoutsAt(0);
  near(r.p1[0], 0); near(r.bloch[2], 1); near(r.bloch[0], 0); near(r.entropy[0], 0);
});

test('|1>: P(1)=1, Bloch -z', () => {
  const r = new StepReadouts(denseTrace([state([0, 1], 1)])).readoutsAt(0);
  near(r.p1[0], 1); near(r.bloch[2], -1);
});

test('|+>: P(1)=0.5, Bloch +x, pure', () => {
  const r = new StepReadouts(denseTrace([state([R, R], 1)])).readoutsAt(0);
  near(r.p1[0], 0.5); near(r.bloch[0], 1); near(r.bloch[2], 0); near(r.entropy[0], 0);
});

test('Bell: Bloch vectors vanish and S_L = 0.5 on both qubits', () => {
  const r = new StepReadouts(denseTrace([state([R, 0, 0, R], 2)])).readoutsAt(0);
  for (let q = 0; q < 2; q += 1) {
    near(r.p1[q], 0.5); near(r.entropy[q], 0.5);
    for (let k = 0; k < 3; k += 1) near(r.bloch[3 * q + k], 0);
  }
});

test('GHZ(3): every qubit maximally mixed', () => {
  const r = new StepReadouts(denseTrace([state([R, 0, 0, 0, 0, 0, 0, R], 3)])).readoutsAt(0);
  for (let q = 0; q < 3; q += 1) { near(r.entropy[q], 0.5); near(r.p1[q], 0.5); }
});

test('agrees with Bloch.js and Purity.js on an entangled-plus-product state', () => {
  const s = state([0.5, 0.5, 0.5, 0, 0.5, 0, 0, 0], 3);
  s.im[1] = 0.3; s.im[4] = -0.2;
  let norm = 0;
  for (let i = 0; i < s.size; i += 1) norm += s.re[i] ** 2 + s.im[i] ** 2;
  for (let i = 0; i < s.size; i += 1) { s.re[i] /= Math.sqrt(norm); s.im[i] /= Math.sqrt(norm); }
  const trace = denseTrace([s]);
  const r = new StepReadouts(trace).readoutsAt(0);
  const bloch = new Bloch(trace);
  const purity = new Purity(trace);
  for (let q = 0; q < 3; q += 1) {
    const v = bloch.vector(q);
    near(r.bloch[3 * q], v.x); near(r.bloch[3 * q + 1], v.y); near(r.bloch[3 * q + 2], v.z);
    near(r.entropy[q], purity.linearEntropy(q));
    near(r.p1[q], (1 - v.z) / 2);
  }
});

test('Dense mode answers for every step and memoises per step', () => {
  const trace = denseTrace([state([1, 0], 1), state([R, R], 1)]);
  const sr = new StepReadouts(trace);
  strictEqual(sr.stepCount, 2);
  strictEqual(sr.dense, true);
  near(sr.readoutsAt(0).p1[0], 0);
  near(sr.readoutsAt(1).p1[0], 0.5);
  strictEqual(sr.readoutsAt(1), sr.readoutsAt(1));
  strictEqual(sr.readoutsAt(2), null);
  strictEqual(sr.readoutsAt(-1), null);
  strictEqual(sr.readoutsAt(0.5), null);
});

test('Ephemeral mode answers only for the current step', () => {
  const sr = new StepReadouts(ephemeralTrace(state([R, R], 1), 3, 2));
  strictEqual(sr.dense, false);
  strictEqual(sr.readoutsAt(1), null);
  near(sr.readoutsAt(2).p1[0], 0.5);
  strictEqual(sr.current(), sr.readoutsAt(2));
});
