// test/inspector/Purity.test.js
// Mirrors src/inspector/Purity.js 1:1 per CONVENTIONS.md #224

import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { Purity } from '../../src/inspector/Purity.js';
import { Bloch } from '../../src/inspector/Bloch.js';
import { mulberry32 } from '../helpers/mulberry32.js';

const TOL = 1e-12;
const SQRT2_INV = 1 / Math.sqrt(2);

function makeMockState(re, im, numQubits) {
  const size = 1 << numQubits;
  return {
    numQubits() { return numQubits; },
    size() { return size; },
    getRe(i) { return re[i]; },
    getIm(i) { return im[i]; },
    probability(i) { const r = re[i]; const ii = im[i]; return r * r + ii * ii; },
    probabilities() {
      const out = new Float64Array(size);
      for (let i = 0; i < size; i += 1) {
        const r = re[i]; const ii = im[i];
        out[i] = r * r + ii * ii;
      }
      return out;
    },
    normSquared() {
      let acc = 0;
      for (let i = 0; i < size; i += 1) {
        const r = re[i]; const ii = im[i];
        acc += r * r + ii * ii;
      }
      return acc;
    },
  };
}

function stepTrace(re, im, numQubits) {
  return { currentState: makeMockState(re, im, numQubits) };
}

function zeroIm(size) {
  return new Float64Array(size);
}

test('Purity: |0> single qubit -> gamma=1, S_L=0', () => {
  const p = new Purity(stepTrace([1, 0], zeroIm(2), 1));
  strictEqual(p.gamma(0), 1.0);
  strictEqual(p.linearEntropy(0), 0.0);
});

test('Purity: |+> single qubit -> gamma=1, S_L=0 (pure state)', () => {
  const re = new Float64Array([SQRT2_INV, SQRT2_INV]);
  const p = new Purity(stepTrace(re, zeroIm(2), 1));
  ok(Math.abs(p.gamma(0) - 1.0) < TOL, '|+> gamma(0) ≈ 1');
  ok(Math.abs(p.linearEntropy(0)) < TOL, '|+> S_L(0) ≈ 0');
});

test('Purity: |00> product state -> gamma=1 on both rows, S_L=0', () => {
  const p = new Purity(stepTrace([1, 0, 0, 0], zeroIm(4), 2));
  for (const q of [0, 1]) {
    strictEqual(p.gamma(q), 1.0, `|00> gamma(${q}) = 1`);
    strictEqual(p.linearEntropy(q), 0.0, `|00> S_L(${q}) = 0`);
  }
});

test('Purity: Bell state via mock -> gamma=0.5 on both rows, S_L=0.5', () => {
  const re = new Float64Array([SQRT2_INV, 0, 0, SQRT2_INV]);
  const p = new Purity(stepTrace(re, zeroIm(4), 2));
  for (const q of [0, 1]) {
    ok(Math.abs(p.gamma(q) - 0.5) < TOL, `Bell gamma(${q}) ≈ 0.5, got ${p.gamma(q)}`);
    ok(Math.abs(p.linearEntropy(q) - 0.5) < TOL, `Bell S_L(${q}) ≈ 0.5, got ${p.linearEntropy(q)}`);
  }
});

test('Purity: 3-qubit GHZ via mock -> gamma=0.5 on all rows, S_L=0.5', () => {
  const re = new Float64Array(8);
  re[0] = SQRT2_INV;
  re[7] = SQRT2_INV;
  const p = new Purity(stepTrace(re, zeroIm(8), 3));
  for (const q of [0, 1, 2]) {
    ok(Math.abs(p.gamma(q) - 0.5) < TOL, `GHZ gamma(${q}) ≈ 0.5, got ${p.gamma(q)}`);
    ok(Math.abs(p.linearEntropy(q) - 0.5) < TOL, `GHZ S_L(${q}) ≈ 0.5, got ${p.linearEntropy(q)}`);
  }
});

test('Purity: computeAll writes gamma into outBuffer for all rows', () => {
  const re = new Float64Array([SQRT2_INV, 0, 0, SQRT2_INV]);
  const p = new Purity(stepTrace(re, zeroIm(4), 2));
  const buf = new Float64Array(2);
  const out = p.computeAll(buf);
  strictEqual(out, buf, 'computeAll returns the same buffer');
  strictEqual(out.length, 2, 'buffer length matches numQubits');
  ok(Math.abs(out[0] - 0.5) < TOL, `computeAll gamma[0] ≈ 0.5, got ${out[0]}`);
  ok(Math.abs(out[1] - 0.5) < TOL, `computeAll gamma[1] ≈ 0.5, got ${out[1]}`);
});

// ---- Intermediate entanglement, bit order, invariants ----


test('Purity: Ry(theta) on q0 then CNOT 0->1 gives gamma = (1 + cos^2 theta) / 2 on both rows', () => {
  for (const theta of [0, 0.3, 0.9, Math.PI / 2, 2.2, Math.PI, -1.1]) {
    const c = Math.cos(theta / 2);
    const s = Math.sin(theta / 2);
    const re = new Float64Array([c, 0, 0, s]);
    const p = new Purity(stepTrace(re, zeroIm(4), 2));
    const expected = (1 + Math.cos(theta) ** 2) / 2;
    ok(Math.abs(p.gamma(0) - expected) < TOL, `theta=${theta} q0`);
    ok(Math.abs(p.gamma(1) - expected) < TOL, `theta=${theta} q1`);
    ok(Math.abs(p.linearEntropy(0) - (1 - expected)) < TOL);
  }
});

test('Purity: complex coherence enters gamma (S.H|0> is pure with complex rho01)', () => {
  const im = new Float64Array([0, SQRT2_INV]);
  const p = new Purity(stepTrace(new Float64Array([SQRT2_INV, 0]), im, 1));
  ok(Math.abs(p.gamma(0) - 1) < TOL);
});

test('Purity: asymmetric product state pins the row <-> bit mapping on q > 0', () => {
  // q0 = |0>, q1 = |1>, q2 = cos(a)|0> + sin(a)|1>  (entangled with nothing).
  const a = 0.6;
  const re = new Float64Array(8);
  re[0b010] = Math.cos(a);
  re[0b110] = Math.sin(a);
  const p = new Purity(stepTrace(re, zeroIm(8), 3));
  const buf = p.computeAll();
  for (let q = 0; q < 3; q++) ok(Math.abs(buf[q] - 1) < TOL, `row ${q} pure`);
  const b = new Bloch(stepTrace(re, zeroIm(8), 3));
  ok(Math.abs(b.vector(0).z - 1) < TOL, 'row 0 is |0>');
  ok(Math.abs(b.vector(1).z + 1) < TOL, 'row 1 is |1>');
  const v2 = b.vector(2);
  ok(Math.abs(v2.z - Math.cos(2 * a)) < TOL && Math.abs(v2.x - Math.sin(2 * a)) < TOL, 'row 2 tilted by 2a');
});

function randomState(n, rng) {
  const size = 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let norm = 0;
  for (let i = 0; i < size; i++) {
    re[i] = rng() - 0.5;
    im[i] = rng() - 0.5;
    norm += re[i] * re[i] + im[i] * im[i];
  }
  const scale = 1 / Math.sqrt(norm);
  for (let i = 0; i < size; i++) { re[i] *= scale; im[i] *= scale; }
  return { re, im };
}

test('Purity/Bloch invariant |r| = sqrt(2 gamma - 1) and 1/2 <= gamma <= 1 on seeded random states', () => {
  const rng = mulberry32(31337);
  for (let trial = 0; trial < 40; trial++) {
    const n = 3;
    const { re, im } = randomState(n, rng);
    const trace = stepTrace(re, im, n);
    const purity = new Purity(trace);
    const bloch = new Bloch(trace);
    for (let q = 0; q < n; q++) {
      const g = purity.gamma(q);
      const v = bloch.vector(q);
      ok(g >= 0.5 - TOL && g <= 1 + TOL, `gamma ${g} out of range`);
      const r = Math.hypot(v.x, v.y, v.z);
      ok(Math.abs(r - Math.sqrt(Math.max(0, 2 * g - 1))) < 1e-7, `trial ${trial} q${q}: |r|=${r}, gamma=${g}`);
      ok(Math.abs(r * r - (2 * g - 1)) < TOL, 'squared form to 1e-12');
    }
  }
});

test('Purity.computeAll without a buffer allocates and returns a Float64Array of per-row gammas', () => {
  const re = new Float64Array([SQRT2_INV, 0, 0, SQRT2_INV]);
  const out = new Purity(stepTrace(re, zeroIm(4), 2)).computeAll();
  ok(out instanceof Float64Array);
  strictEqual(out.length, 2);
  ok(Math.abs(out[0] - 0.5) < TOL && Math.abs(out[1] - 0.5) < TOL);
});
