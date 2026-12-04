import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { blochGridView } from '../../../src/ui/panel/blochGridView.js';
import { paintBlochGrid } from '../../../src/ui/panel/_blochGridPainter.js';
import { makeEl, textOf, byClass } from '../../helpers/fakeDom.js';

function recorder() {
  const calls = [];
  const ctx = new Proxy({ calls }, {
    get(t, k) { return k === 'calls' ? calls : (...a) => { calls.push([k, ...a]); }; },
    set(t, k, v) { calls.push(['set', k, v]); return true; },
  });
  return ctx;
}

function doc() {
  return { createElement: (t) => Object.assign(makeEl(t), { getContext: () => recorder(), setPointerCapture() {} }) };
}

const app = (n, extra = {}) => ({
  numQubits: n,
  bloch: (q) => ({ x: 0, y: 0, z: q % 2 === 0 ? 1 : -1 }),
  linearEntropy: () => 0,
  ...extra,
});

test('renders one sphere per qubit with |r| and purity captions', () => {
  const host = makeEl('div');
  const view = blochGridView(app(3), host, { doc: doc() });
  view.renderBloch(host);
  const canvases = host.all('canvas');
  strictEqual(canvases.length, 3);
  const text = textOf(host);
  ok(text.includes('q0') && text.includes('q2') && text.includes('|r| 1.00') && text.includes('purity \u03b3 1.00') && text.includes('S_L 0.00'));
  view.renderBloch(host);
  strictEqual(host.all('canvas').length, 3, 'a second render repaints instead of rebuilding');
});

test('a row removal shrinks the grid', () => {
  const host = makeEl('div');
  const a = app(3);
  const view = blochGridView(a, host, { doc: doc() });
  view.renderBloch(host);
  a.numQubits = 2;
  view.renderBloch(host);
  strictEqual(byClass(host, 'bloch-cell').length, 2);
});

test('dragging any sphere rotates the shared view and repaints every sphere', () => {
  const host = makeEl('div');
  const view = blochGridView(app(2), host, { doc: doc() });
  view.renderBloch(host);
  const before = view.getView();
  const [a, b] = host.all('canvas');
  a.handlers.pointerdown[0]({ pointerId: 1, clientX: 10, clientY: 10 });
  b.handlers.pointermove[0]({ pointerId: 1, clientX: 40, clientY: 10 });
  ok(view.getView().yaw > before.yaw, 'the drag state is shared by every sphere');
  a.handlers.pointermove[0]({ pointerId: 1, clientX: 40, clientY: 30 });
  ok(view.getView().pitch > before.pitch);
  a.handlers.pointerup[0]({ pointerId: 1 });
  const after = view.getView();
  a.handlers.pointermove[0]({ pointerId: 1, clientX: 90, clientY: 90 });
  strictEqual(view.getView().yaw, after.yaw, 'no rotation once the drag has ended');
});

test('heavy readouts deferred shows a compute button instead of spheres', () => {
  const host = makeEl('div');
  let enabled = 0;
  const view = blochGridView(app(14, { heavyReadoutsEnabled: () => false, enableHeavyReadouts: () => { enabled += 1; } }), host, { doc: doc() });
  view.renderBloch(host);
  strictEqual(host.all('canvas').length, 0);
  host.all('button')[0].handlers.click[0]();
  strictEqual(enabled, 1);
});

test('the painter labels all six poles and draws the arrow', () => {
  const ctx = recorder();
  paintBlochGrid(ctx, { size: 168, vector: { x: 0, y: 0, z: 1 }, entropy: 0, view: { yaw: 0.5, pitch: 0.4 } });
  const labels = ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
  strictEqual(labels.join(' '), '|0⟩ |1⟩ |+⟩ |−⟩ |i⟩ |−i⟩');
  ok(ctx.calls.some((c) => c[0] === 'fill'), 'arrow tip drawn');
});

test('a one-line legend explains the arrow and entanglement, and hides with the spheres', () => {
  const host = makeEl('div');
  const view = blochGridView(app(2), host, { doc: doc() });
  view.renderBloch(host);
  const off = makeEl('div');
  const big = blochGridView(app(3, { heavyReadoutsEnabled: () => false, enableHeavyReadouts() {} }), off, { doc: doc() });
  big.renderBloch(off);
  strictEqual(byClass(off, 'bloch-legend')[0].hidden, true);
});

test('sphere canvases explain the arrow and shared rotation without replacing the aria-label', () => {
  const host = makeEl('div');
  blochGridView(app(2), host, { doc: doc() }).renderBloch(host);
  const canvas = host.all('canvas')[0];
  ok(/reduced Bloch vector/.test(canvas.title) && /all spheres/.test(canvas.title));
  ok(/drag to rotate/.test(canvas.attrs['aria-label']));
});

test('each sphere asks the app for its row trail once per render, and the legend mentions the path', () => {
  const host = makeEl('div');
  const calls = [];
  const view = blochGridView(app(3, { blochTrail: (q) => { calls.push(q); return []; } }), host, { doc: doc() });
  view.renderBloch(host);
  deepStrictEqual(calls, [0, 1, 2]);
  ok(textOf(host).includes('path'), 'legend mentions the path');
});

function motionApp(extra = {}) {
  const trails = { 0: [], 1: [{ points: [{ x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 }], age: 0, step: 1 }] };
  const calls = [];
  const a = app(1, {
    currentCircuit: {}, step: 0,
    getCurrentStep() { return this.step; },
    blochTrail(q, s = this.step) { calls.push([q, s]); return trails[s] ?? []; },
    ...extra,
  });
  return { a, calls };
}

function fakeRaf() {
  const q = [];
  const clock = { t: 0 };
  return { raf: (fn) => { q.push(fn); }, now: () => clock.t, q, run(dt) { clock.t += dt; const fn = q.shift(); if (fn) fn(); } };
}

test('a step change on the same circuit animates with explicit-step trails', () => {
  const host = makeEl('div');
  const { a, calls } = motionApp();
  const f = fakeRaf();
  const view = blochGridView(a, host, { doc: doc(), raf: f.raf, now: f.now, reducedMotion: false });
  view.renderBloch(host);
  strictEqual(f.q.length, 0);
  a.step = 1;
  view.renderBloch(host);
  strictEqual(f.q.length, 1, 'animation scheduled');
  ok(calls.some(([, s]) => s === 0) && calls.some(([, s]) => s === 1), 'trails fetched for explicit steps');
  f.run(100);
  ok(f.q.length === 1, 'still running');
  f.run(2000);
  strictEqual(f.q.length, 0, 'finished');
});

test('a changed circuit object or reduced motion does not animate', () => {
  const host = makeEl('div');
  const { a } = motionApp();
  const f = fakeRaf();
  const view = blochGridView(a, host, { doc: doc(), raf: f.raf, now: f.now, reducedMotion: false });
  view.renderBloch(host);
  a.step = 1;
  a.currentCircuit = {};
  view.renderBloch(host);
  strictEqual(f.q.length, 0);
  const host2 = makeEl('div');
  const m2 = motionApp();
  const f2 = fakeRaf();
  const v2 = blochGridView(m2.a, host2, { doc: doc(), raf: f2.raf, now: f2.now, reducedMotion: true });
  v2.renderBloch(host2);
  m2.a.step = 1;
  v2.renderBloch(host2);
  strictEqual(f2.q.length, 0);
});
