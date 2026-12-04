import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Condition as C } from '../../../src/ui/analysis/Condition.js';

const h = Math.SQRT1_2;
const bell = { re: Float64Array.of(h, 0, 0, h), im: new Float64Array(4) };
const ghz = { re: Float64Array.of(h, 0, 0, 0, 0, 0, 0, h), im: new Float64Array(8) };
const prod = { re: Float64Array.of(0.5, 0.5, 0.5, 0.5), im: new Float64Array(4) }; // |++>
const ev = (c, s, n, step = 0) => C.evaluate(c, s.re, s.im, n, step);

test('labels are big-endian', () => {
  strictEqual(C.label(C.basisProb(3, '>', 0.5), 3), 'P(|011⟩) > 0.50');
  strictEqual(C.label(C.qubitP1(2, '<', 0.25), 3), 'P(q2 = 1) < 0.25');
  strictEqual(C.label(C.entanglement(0, '>', 0.4), 2), 'S_L(q0) > 0.400');
  strictEqual(C.label(C.step(4), 2), 'Step = 4');
});

test('basisProb on Bell and GHZ', () => {
  strictEqual(ev(C.basisProb(0, '>', 0.4), bell, 2), true);
  strictEqual(ev(C.basisProb(3, '>', 0.4), bell, 2), true);
  strictEqual(ev(C.basisProb(1, '>', 0.01), bell, 2), false);
  strictEqual(ev(C.basisProb(7, '>', 0.4), ghz, 3), true);
  strictEqual(ev(C.basisProb(7, '<', 0.4), ghz, 3), false);
  strictEqual(ev(C.basisProb(99, '<', 1), ghz, 3), false);
});

test('qubitP1 is 0.5 for each Bell/GHZ row, 0 for a basis state', () => {
  for (let q = 0; q < 3; q++) {
    strictEqual(ev(C.qubitP1(q, '>', 0.49), ghz, 3), true);
    strictEqual(ev(C.qubitP1(q, '<', 0.51), ghz, 3), true);
  }
  strictEqual(ev(C.qubitP1(0, '<', 0.01), { re: Float64Array.of(1, 0), im: new Float64Array(2) }, 1), true);
});

test('entanglement: maximal for Bell/GHZ rows, zero for product', () => {
  for (let q = 0; q < 2; q++) strictEqual(ev(C.entanglement(q, '>', 0.49), bell, 2), true);
  for (let q = 0; q < 3; q++) strictEqual(ev(C.entanglement(q, '>', 0.49), ghz, 3), true);
  for (let q = 0; q < 2; q++) strictEqual(ev(C.entanglement(q, '<', 0.005), prod, 2), true);
});

test('entanglement is phase aware (imaginary coherence)', () => {
  const s = { re: Float64Array.of(h, 0), im: Float64Array.of(0, h) }; // |0> + i|1>
  strictEqual(ev(C.entanglement(0, '<', 0.005), s, 1), true);
});

test('step condition', () => {
  strictEqual(ev(C.step(2), bell, 2, 2), true);
  strictEqual(ev(C.step(2), bell, 2, 3), false);
});

test('serialize/parse round trip and rejection', () => {
  for (const c of [C.basisProb(3, '>', 0.5), C.qubitP1(1, '<', 0.2), C.entanglement(0, '>', 0.35), C.step(3)]) {
    deepStrictEqual(C.parse(JSON.parse(JSON.stringify(C.serialize(c))), 2), c);
  }
  strictEqual(C.parse(null), null);
  strictEqual(C.parse({ kind: 'nope' }), null);
  strictEqual(C.parse({ kind: 'basisProb', basis: 4, op: '>', value: 0.5 }, 2), null);
  strictEqual(C.parse({ kind: 'qubitP1', row: 2, op: '>', value: 0.5 }, 2), null);
  strictEqual(C.parse({ kind: 'qubitP1', row: 0, op: '=', value: 0.5 }, 2), null);
  strictEqual(C.parse({ kind: 'step', step: -1 }), null);
});

test('entanglement uses S_L on [0, 0.5]; legacy saved conditions are halved on parse', () => {
  strictEqual(ev(C.entanglement(0, '<', 0.51), bell, 2), true);
  strictEqual(ev(C.entanglement(0, '>', 0.5), bell, 2), false, 'S_L never exceeds 0.5');
  const legacy = { kind: 'entanglement', row: 0, op: '>', value: 0.9 }; // old 1 - |r|^2 scale
  const parsed = C.parse(legacy, 2);
  strictEqual(parsed.value, 0.45);
  strictEqual(parsed.scale, 'sl');
  strictEqual(C.parse(parsed, 2).value, 0.45, 'already-migrated conditions are not halved again');
});
