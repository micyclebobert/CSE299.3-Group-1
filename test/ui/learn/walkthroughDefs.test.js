import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { walkthroughDefs } from '../../../src/ui/learn/walkthroughDefs.js';
import { makeWalkthroughContext } from '../../../src/ui/learn/walkthroughContext.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { facade } from '../../helpers/analysisFixtures.js';
import { Selection } from '../../../src/editor/Selection.js';

const S = Math.SQRT1_2;
const def = (id) => walkthroughDefs.find((d) => d.id === id);
const circuit = (n, ...columns) => Serializer.fromJson(JSON.stringify({ format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: n,
  columns: columns.map((c) => c.map(([gate, target, ...controls]) => ({ gate, target, ...(controls.length ? { controls: controls.map((row) => ({ row, on: true })) } : {}) }))) }));
const ctxOf = (c, amps, extra = {}) => makeWalkthroughContext({ circuit: c, state: facade(Float64Array.from(amps)), step: c.columns.length, ...extra });
const step = (id, i, ctx) => def(id).steps[i].check(ctx);

test('four walkthroughs with titled, checkable steps and valid targets', () => {
  strictEqual(walkthroughDefs.length, 4);
  for (const d of walkthroughDefs) {
    ok(d.steps.length >= 3 && d.summary.length > 0, d.id);
    for (const s of d.steps) {
      ok(s.title && s.body && s.hint && typeof s.check === 'function', `${d.id}: ${s.title}`);
      ok(/^(#|canvas:)/.test(s.target), s.target);
    }
  }
});

test('superposition steps follow H, row selection and the Bloch tab', () => {
  const empty = circuit(1, []);
  strictEqual(step('superposition', 0, ctxOf(empty, [1, 0])), false);
  const h = circuit(1, [['H', 0]]);
  const plus = [S, S];
  ok(step('superposition', 0, ctxOf(h, plus)));
  strictEqual(step('superposition', 1, ctxOf(h, plus)), false);
  ok(step('superposition', 1, ctxOf(h, plus, { selection: Selection.ofRows(0) })));
  strictEqual(step('superposition', 2, ctxOf(h, plus, { tab: 'state' })), false);
  ok(step('superposition', 2, ctxOf(h, plus, { tab: 'bloch' })));
});

test('entanglement needs a Bell state, not just any two gates', () => {
  const bell = circuit(2, [['H', 0]], [['CNOT', 1, 0]]);
  ok(step('entanglement', 1, ctxOf(bell, [S, 0, 0, S])));
  ok(step('entanglement', 2, ctxOf(bell, [S, 0, 0, S])));
  ok(step('entanglement', 3, ctxOf(bell, [S, 0, 0, S])));
  strictEqual(step('entanglement', 3, ctxOf(bell, [S, S, 0, 0])), false);
  ok(step('entanglement', 4, ctxOf(bell, [S, 0, 0, S], { tab: 'bloch' })));
  strictEqual(step('entanglement', 2, ctxOf(circuit(2, [['H', 0]]), [S, S, 0, 0])), false);
});

test('interference distinguishes H-H from H-Z-H', () => {
  const hh = circuit(1, [['H', 0]], [['H', 0]]);
  strictEqual(step('interference', 1, ctxOf(hh, [1, 0])), false);
  strictEqual(step('interference', 2, ctxOf(hh, [1, 0])), false);
  ok(step('interference', 1, ctxOf(circuit(1, [['H', 0]], [['Z', 0]]), [S, -S])));
  const hzh = circuit(1, [['H', 0]], [['Z', 0]], [['H', 0]]);
  ok(step('interference', 2, ctxOf(hzh, [0, 1])));
  strictEqual(step('interference', 2, ctxOf(hzh, [1, 0])), false);
});

test('phase kickback needs the controlled phase and the final flip of the control', () => {
  const done = circuit(2, [['H', 0], ['X', 1]], [['CZ', 1, 0]], [['H', 0]]);
  const final = [0, 0, 0, 1];
  ok(step('kickback', 0, ctxOf(done, final)));
  ok(step('kickback', 1, ctxOf(done, final)));
  ok(step('kickback', 2, ctxOf(done, final)));
  ok(step('kickback', 3, ctxOf(done, final)));
  const noCz = circuit(2, [['H', 0], ['X', 1]], [['H', 0]]);
  strictEqual(step('kickback', 2, ctxOf(noCz, [S, 0, S, 0])), false);
  strictEqual(step('kickback', 3, ctxOf(noCz, [S, 0, S, 0])), false);
});
