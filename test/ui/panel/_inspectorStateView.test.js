import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { initInspectorStateView } from '../../../src/ui/panel/_inspectorStateView.js';
import { makeEl, fakeDoc, textOf, byClass } from '../../helpers/fakeDom.js';

const doc = fakeDoc();
const amp = (re, im) => ({ re, im, prob: re * re + im * im });

function appWith(amps, extra = {}) {
  const n = Math.log2(amps.length);
  const calls = [];
  const app = {
    numQubits: n, amplitudes: () => amps, densityMatrix: () => ({ rho00: 0.5, rho11: 0.5, re01: 0.5, im01: 0 }),
    setHighlightBasis: (i) => { calls.push(i); app._basis = i; }, getHighlightBasis: () => app._basis ?? null, _basis: null, ...extra,
  };
  return { app, calls };
}

const bell = [amp(Math.SQRT1_2, 0), amp(0, 0), amp(0, 0), amp(0, Math.SQRT1_2)];

test('one table lists populated kets without a star prefix, with bars, discs and probability', () => {
  const { app } = appWith(bell);
  const root = makeEl('div');
  initInspectorStateView(app, root, { doc }).renderState();
  const rows = byClass(root, 'state-row').filter((r) => !r.className.includes('state-head'));
  strictEqual(rows.length, 2, 'the two ~0 states are hidden by default');
  const text = textOf(rows[0]);
  ok(text.includes('|00⟩') && !text.includes('★'), 'big-endian ket, no star');
  ok(text.includes('50.00%') && text.includes('1/√2'));
  strictEqual(byClass(rows[1], 'phase-disc').length, 1);
  ok(textOf(rows[1]).includes('π/2'), 'phase as a pi fraction');
  ok(textOf(root).includes('q0 is the top row'), 'bit-order legend chip');
  strictEqual(root.all('canvas').length, 0, 'no separate chart canvas');
  strictEqual(byClass(root, 'state-table').length, 1);
});

test('clicking a row picks its basis state and clicking again clears it', () => {
  const { app, calls } = appWith(bell);
  const root = makeEl('div');
  initInspectorStateView(app, root, { doc }).renderState();
  const row = () => byClass(root, 'state-row').filter((r) => !r.className.includes('state-head'))[1];
  row().handlers.click[0]();
  strictEqual(calls[0], 3);
  ok(row().className.includes('selected'));
  row().handlers.click[0]();
  strictEqual(calls[1], null);
});

test('hide-~0 off, search and sort controls rebuild the table', () => {
  const { app } = appWith(bell);
  const root = makeEl('div');
  initInspectorStateView(app, root, { doc }).renderState();
  const count = () => byClass(root, 'state-row').length - 1;
  const bar = byClass(root, 'state-controls')[0];
  const [hide] = bar.all('input');
  hide.checked = false;
  hide.handlers.change[0]();
  strictEqual(count(), 4);
  const search = byClass(root, 'state-search')[0];
  search.value = '11';
  search.handlers.input[0]();
  strictEqual(count(), 1);
  const toggle = bar.all('button')[0];
  toggle.handlers.click[0]();
  strictEqual(toggle.textContent, 'Decimals');
  ok(textOf(root).includes('0.0000 + 0.7071i'));
});

test('density matrices sit in a collapsible Advanced section; heavy readouts can be deferred', () => {
  const { app } = appWith(bell);
  const root = makeEl('div');
  initInspectorStateView(app, root, { doc }).renderState();
  const adv = byClass(root, 'state-advanced')[0];
  strictEqual(adv.tagName, 'details');
  ok(textOf(adv).includes('Advanced') && textOf(adv).includes('q1'));
  let enabled = 0;
  const { app: big } = appWith(bell, { heavyReadoutsEnabled: () => false, enableHeavyReadouts: () => { enabled += 1; } });
  const r2 = makeEl('div');
  initInspectorStateView(big, r2, { doc }).renderState();
  r2.all('button').find((b) => b.textContent === 'Compute now').handlers.click[0]();
  strictEqual(enabled, 1);
});

test('without an inspector source the table says readouts are unavailable', () => {
  const root = makeEl('div');
  initInspectorStateView({ numQubits: 2, densityMatrix: () => ({ rho00: 1, rho11: 0, re01: 0, im01: 0 }), setHighlightBasis() {}, getHighlightBasis: () => null }, root, { doc }).renderState();
  ok(textOf(root).includes('State readouts unavailable (inspector module not loaded)'));
  ok(!textOf(root).includes('No basis states match'));
});

test('controls, magnitude bars, rows and density-matrix headers carry accurate tooltips', () => {
  const { app } = appWith(bell);
  const root = makeEl('div');
  initInspectorStateView(app, root, { doc }).renderState();
  const titles = [];
  const walk = (e) => { if (e.title) titles.push(e.title); for (const c of e.children ?? []) walk(c); };
  walk(root);
  const has = (re) => titles.some((t) => re.test(t));
  ok(has(/1e-9/), 'hide threshold');
  ok(has(/10 matches/), 'filter rule');
  ok(has(/rightmost bit/), 'bit order chip');
  ok(has(/Magnitude \|α\| = 0\.7071/), 'bar value');
  ok(has(/phase angle/), 'phase disc');
  ok(has(/traced out/), 'density matrix summary');
  ok(has(/off-diagonal/), 'rho01 headers');
});
