import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { renderColumnCard, renderRowCard, renderSummaryCard } from '../../../src/ui/details/_infoCardsView.js';
import { makeEl, fakeDoc, textOf, byClass } from '../../helpers/fakeDom.js';

const doc = fakeDoc();

test('column card lists gates and the diff table', () => {
  const root = makeEl('div');
  renderColumnCard(root, { title: 'Column 1', gates: ['H on row 0'], hasState: true, unchanged: false, changes: [{ label: '|0⟩', before: '1', after: '1/√2', probBefore: '100%', probAfter: '50%', delta: '\u221250%' }] }, { doc });
  const text = textOf(root);
  ok(text.includes('Column 1') && text.includes('H on row 0'));
  const rows = byClass(root, 'details-diff-row');
  strictEqual(rows.length, 1, 'one stacked row per changed basis state');
  ok(textOf(rows[0]).includes('|0⟩') && textOf(rows[0]).includes('1 \u2192 1/√2') && textOf(rows[0]).includes('(\u221250%)'));
});

test('column card without state hides the diff; unchanged says so', () => {
  const a = makeEl('div');
  renderColumnCard(a, { title: 'C', gates: [], hasState: false, changes: [], unchanged: false }, { doc });
  ok(!textOf(a).includes('before'));
  ok(textOf(a).includes('Empty column'));
  const b = makeEl('div');
  renderColumnCard(b, { title: 'C', gates: ['x'], hasState: true, changes: [], unchanged: true }, { doc });
  ok(textOf(b).includes('leaves every amplitude unchanged'));
});

test('row card draws a sphere and words the purity; unavailable hides it', () => {
  const root = makeEl('div');
  let painted = 0;
  const canvas = { ...makeEl('canvas'), getContext: () => new Proxy({}, { get: () => () => { painted += 1; }, set: () => true }) };
  const d = { createElement: (t) => (t === 'canvas' ? Object.assign(makeEl('canvas'), { getContext: canvas.getContext, width: 0, height: 0 }) : makeEl(t)) };
  renderRowCard(root, { title: 'q0', available: true, bloch: { x: 0, y: 0, z: 1 }, length: 1, p0: 1, p1: 0, entropy: 0, purity: 'pure, not entangled with the rest of the register' }, { doc: d });
  ok(painted > 0);
  ok(textOf(root).includes('P(0) = 100%'));
  ok(textOf(root).includes('pure, not entangled'));
  const none = makeEl('div');
  renderRowCard(none, { title: 'q1', available: false }, { doc });
  ok(textOf(none).includes('not available'));
  strictEqual(none.querySelector('canvas'), null);
});

test('summary card shows size, step and outcomes only when provided', () => {
  const root = makeEl('div');
  renderSummaryCard(root, { note: '', qubits: 2, columns: 3, totalGates: 4, counts: [{ name: 'H', count: 2 }], step: 1, total: 3, outcomes: [{ label: '|00⟩', prob: 0.5 }] }, { doc });
  const text = textOf(root);
  ok(text.includes('2 qubits, 3 columns, 4 gates') && text.includes('H ×2') && text.includes('Step 1 of 3') && text.includes('|00⟩  50%'));
  const bare = makeEl('div');
  renderSummaryCard(bare, { note: '2 items selected', qubits: 1, columns: 1, totalGates: 1, counts: [], step: 0, total: 0, outcomes: null }, { doc });
  ok(textOf(bare).includes('2 items selected'));
  ok(!textOf(bare).includes('Most likely'));
});

test('row card with a trail still renders its sphere', () => {
  const root = makeEl('div');
  const d = { createElement: (t) => (t === 'canvas' ? Object.assign(makeEl('canvas'), { getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), width: 0, height: 0 }) : makeEl(t)) };
  renderRowCard(root, { title: 'q0', available: true, bloch: { x: 0, y: 0, z: 1 }, length: 1, p0: 1, p1: 0, entropy: 0, purity: 'pure', trail: [{ points: [{ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }], age: 0 }] }, { doc: d });
  strictEqual(byClass(root, 'details-bloch').length, 1, 'sphere canvas rendered');
});

test('row card with a motion paints the first frame, animates, and stops when disconnected', () => {
  const root = makeEl('div');
  let canvas = null;
  const d = { createElement: (t) => { const e = makeEl(t); if (t === 'canvas') { canvas = e; e.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true }); } return e; } };
  const q = [];
  const clock = { t: 0 };
  const motion = { base: [], forward: true, moving: [{ points: [{ x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 }], age: 0, step: 1 }] };
  const cancel = renderRowCard(root, { title: 'q0', available: true, bloch: { x: 1, y: 0, z: 0 }, length: 1, p0: 0.5, p1: 0.5, entropy: 0, purity: 'pure' }, { doc: d, motion, raf: (fn) => { q.push(fn); }, now: () => clock.t });
  strictEqual(typeof cancel, 'function');
  strictEqual(q.length, 1);
  canvas.isConnected = false;
  clock.t = 50;
  q.shift()();
  while (q.length) q.shift()();
  strictEqual(q.length, 0, 'the loop drains once the canvas is detached');
});
