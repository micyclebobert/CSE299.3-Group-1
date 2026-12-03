// =============================================================================
// test/measurement/measurement.test.js
// -----------------------------------------------------------------------------
// Mirrors src/measurement/measurement.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { strictEqual, ok, throws } from 'assert';
import { StateVector } from '../../src/core/StateVector.js';
import { collapse, sampleHistogram } from '../../src/measurement/measurement.js';
import { evaluate } from '../../src/sim/Evaluator.js';
import { flattenCircuit } from '../../src/circuit/Flatten.js';
import { scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { randomCircuit } from '../helpers/randomCircuit.js';
import { mulberry32 } from '../helpers/mulberry32.js';

// Seed the GateRegistry so evaluate() can resolve gate IDs.
import '../../src/main.js';

function circuitFromOps(ops, n) {
  const columns = ops.map(
    (op) =>
      new GateColumn({
        gates: [
          new Gate({
            name: op.gateId,
            target: op.target,
            controls: op.controls || [],
            thetaRad: op.theta,
          }),
        ],
      }),
  );
  return new Circuit({ numQubits: n, columns });
}

// Chi-square goodness of fit against the state's own Born probabilities. The
// critical value (alpha = 0.001) uses the Wilson-Hilferty approximation for the
// observed dof; with a fixed seed the outcome is deterministic.
function chiSquarePasses(hist, state, shots) {
  const probs = state.probabilities();
  let stat = 0;
  let bins = 0;
  let pooledExpected = 0;
  let pooledObserved = 0;
  for (let i = 0; i < probs.length; i++) {
    const expected = probs[i] * shots;
    const observed = hist.get(i) || 0;
    if (expected === 0) { strictEqual(observed, 0, `impossible outcome ${i} was sampled`); continue; }
    if (expected < 5) { pooledExpected += expected; pooledObserved += observed; continue; }
    stat += (observed - expected) ** 2 / expected;
    bins += 1;
  }
  if (pooledExpected >= 5) { stat += (pooledObserved - pooledExpected) ** 2 / pooledExpected; bins += 1; }
  const dof = bins - 1;
  if (dof < 1) return;
  const z = 3.0902; // upper 0.001 normal quantile
  const critical = dof * (1 - 2 / (9 * dof) + z * Math.sqrt(2 / (9 * dof))) ** 3;
  ok(stat < critical, `chi-square ${stat.toFixed(2)} >= critical ${critical.toFixed(2)} (dof ${dof})`);
}

function plusState() {
  const circuit = circuitFromOps(
    [{ gateId: 'H', target: 0, controls: [] }],
    1,
  );
  return evaluate(scheduleColumns(flattenCircuit(circuit)), 1);
}

function buffersEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

test('collapse on |0> yields index 0', () => {
  const state = new StateVector(2);
  const idx = collapse(state);
  strictEqual(idx, 0);
  strictEqual(state.getRe(0), 1);
  strictEqual(state.getIm(0), 0);
  for (let i = 1; i < 4; i++) {
    strictEqual(state.getRe(i), 0);
    strictEqual(state.getIm(i), 0);
  }
});

test('collapse on |11> (index 3) yields index 3', () => {
  const state = new StateVector(2);
  state.getRawRe()[0] = 0.0; // zero the |0> amplitude set by constructor
  state.getRawRe()[3] = 1.0;
  const idx = collapse(state);
  strictEqual(idx, 3);
  strictEqual(state.getRe(3), 1);
  for (let i = 0; i < 3; i++) {
    strictEqual(state.getRe(i), 0);
    strictEqual(state.getIm(i), 0);
  }
});

test('sampleHistogram returns a Map with counts summing to shots', () => {
  const state = new StateVector(1);
  state.getRawRe()[0] = 1 / Math.sqrt(2);
  state.getRawRe()[1] = 1 / Math.sqrt(2);
  const hist = sampleHistogram(state, 100);
  ok(hist instanceof Map);
  let total = 0;
  for (const v of hist.values()) total += v;
  strictEqual(total, 100);
});

test('sampleHistogram throws on invalid shots', () => {
  const state = new StateVector(1);
  let threw = false;
  try { sampleHistogram(state, 0); } catch { threw = true; }
  strictEqual(threw, true);
});

test('collapse on non-StateVector throws TypeError', () => {
  throws(() => collapse({}), TypeError);
  throws(() => collapse(null), TypeError);
  throws(() => collapse(42), TypeError);
  throws(() => collapse('state'), TypeError);
});

test('sampleHistogram on non-StateVector throws TypeError', () => {
  throws(() => sampleHistogram({}, 10), TypeError);
  throws(() => sampleHistogram(null, 10), TypeError);
  throws(() => sampleHistogram(42, 10), TypeError);
});

test('sampleHistogram rejects non-integer, negative, and non-number shots', () => {
  const state = new StateVector(1);
  throws(() => sampleHistogram(state, 10.5), TypeError);
  throws(() => sampleHistogram(state, -3), TypeError);
  throws(() => sampleHistogram(state, '10'), TypeError);
  throws(() => sampleHistogram(state, 0), TypeError);
  throws(() => sampleHistogram(state, NaN), TypeError);
});

test('Born sampling of H|0> = |+> is 50/50 (seeded, exact reproducible counts)', () => {
  const state = plusState();
  strictEqual(state.getRe(0), 1 / Math.sqrt(2));
  strictEqual(state.getRe(1), 1 / Math.sqrt(2));
  const first = sampleHistogram(state, 10000, mulberry32(7));
  const again = sampleHistogram(state, 10000, mulberry32(7));
  strictEqual((first.get(0) || 0) + (first.get(1) || 0), 10000);
  strictEqual(first.get(0), again.get(0), 'same seed must give the same histogram');
  chiSquarePasses(first, state, 10000);
});

test('collapse on prob=1 basis state always yields that index', () => {
  for (let s = 0; s < 100; s++) {
    const state = new StateVector(2);
    state.getRawRe()[0] = 0.0;
    state.getRawRe()[3] = 1.0;
    strictEqual(collapse(state), 3);
    strictEqual(state.getRe(3), 1);
  }
});

test('sampleHistogram does not mutate the source state', () => {
  const state = plusState();
  const beforeRe = Array.from(state.getRawRe());
  const beforeIm = Array.from(state.getRawIm());

  sampleHistogram(state, 10000);

  ok(buffersEqual(state.getRawRe(), beforeRe), 're buffer changed after sampling');
  ok(buffersEqual(state.getRawIm(), beforeIm), 'im buffer changed after sampling');
});

test('seeded chi-square: sampleHistogram matches Born probabilities of random superpositions', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const circuit = randomCircuit(mulberry32(seed * 101), { numQubits: 3, columns: 6, maxPerColumn: 2 });
    const state = evaluate(scheduleColumns(flattenCircuit(circuit)), 3);
    const shots = 20000;
    chiSquarePasses(sampleHistogram(state, shots, mulberry32(seed)), state, shots);
  }
});

test('seeded chi-square: Rx(1.0)|0> is non-uniform and sampled accordingly', () => {
  const state = evaluate(scheduleColumns(flattenCircuit(circuitFromOps([{ gateId: 'Rx', target: 0, theta: 1.0 }], 1))), 1);
  ok(Math.abs(state.probability(0) - 0.5) > 0.2, 'fixture must be clearly non-uniform');
  chiSquarePasses(sampleHistogram(state, 20000, mulberry32(3)), state, 20000);
});

test('collapse with a seeded rng follows the Born distribution and leaves a basis state', () => {
  const source = evaluate(scheduleColumns(flattenCircuit(randomCircuit(mulberry32(555), { numQubits: 3, columns: 6, maxPerColumn: 2 }))), 3);
  const rng = mulberry32(99);
  const hist = new Map();
  const shots = 20000;
  for (let s = 0; s < shots; s++) {
    const state = source.clone();
    const idx = collapse(state, rng);
    hist.set(idx, (hist.get(idx) || 0) + 1);
    strictEqual(state.getRe(idx), 1);
    strictEqual(state.normSquared(), 1);
  }
  chiSquarePasses(hist, source, shots);
});

test('collapse picks the outcome selected by the injected rng deterministically', () => {
  const state = plusState();
  strictEqual(collapse(state.clone(), () => 0), 0);
  strictEqual(collapse(state.clone(), () => 0.25), 0);
  strictEqual(collapse(state.clone(), () => 0.75), 1);
  strictEqual(collapse(state.clone(), () => 0.9999999), 1);
});

test('sampleHistogram never mutates its input, even with non-trivial states', () => {
  const state = evaluate(scheduleColumns(flattenCircuit(randomCircuit(mulberry32(8), { numQubits: 3, columns: 6 }))), 3);
  const re = Float64Array.from(state.getRawRe());
  const im = Float64Array.from(state.getRawIm());
  sampleHistogram(state, 500, mulberry32(1));
  ok(buffersEqual(state.getRawRe(), re));
  ok(buffersEqual(state.getRawIm(), im));
});

test('zero-norm and non-finite states throw a descriptive error', () => {
  const zero = new StateVector(2);
  zero.getRawRe()[0] = 0;
  throws(() => collapse(zero), /norm\^2 0/);
  throws(() => sampleHistogram(zero, 10), /norm\^2 0/);
  const bad = new StateVector(1);
  bad.getRawRe()[0] = NaN;
  throws(() => collapse(bad), /Cannot measure a state/);
  throws(() => sampleHistogram(bad, 10), /Cannot measure a state/);
  ok(buffersEqual(zero.getRawRe(), new Float64Array(4)), 'a refused state is left untouched');
});

test('unnormalized states are sampled proportionally to their weights', () => {
  const state = new StateVector(1);
  state.getRawRe()[0] = 1;
  state.getRawRe()[1] = 2; // weights 1 : 4
  const hist = sampleHistogram(state, 20000, mulberry32(21));
  const expected = new StateVector(1);
  expected.getRawRe()[0] = Math.sqrt(0.2);
  expected.getRawRe()[1] = Math.sqrt(0.8);
  chiSquarePasses(hist, expected, 20000);
  strictEqual(collapse(state.clone(), () => 0.5), 1);
  strictEqual(collapse(state.clone(), () => 0.1), 0);
});
