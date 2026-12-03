// History.test.js - Tests for undo/redo history
// Mirrors src/state/History.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual, throws } from 'assert';
import { History } from '../../src/state/History.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { mulberry32 } from '../helpers/mulberry32.js';

// Fixed seed: every run generates the same circuits, so failures reproduce.
const rand = mulberry32(0x5eed1234);

const GATE_NAMES = ['I', 'X', 'Y', 'Z', 'H', 'S', 'T'];

function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}

function randomGate(numQubits) {
  const target = randInt(0, numQubits - 1);
  return new Gate({ name: GATE_NAMES[randInt(0, GATE_NAMES.length - 1)], target });
}

function randomColumn(numQubits) {
  const gateCount = randInt(0, 2);
  const usedRows = new Set();
  const gates = [];
  for (let i = 0; i < gateCount; i++) {
    let target;
    let tries = 0;
    do {
      target = randInt(0, numQubits - 1);
      tries += 1;
      if (tries > 50) break;
    } while (usedRows.has(target));
    if (usedRows.has(target)) break;
    usedRows.add(target);
    gates.push(new Gate({ name: GATE_NAMES[randInt(0, GATE_NAMES.length - 1)], target }));
  }
  return new GateColumn({ gates });
}

function randomCircuit() {
  const numQubits = randInt(1, 4);
  const columnCount = randInt(0, 4);
  const columns = [];
  for (let i = 0; i < columnCount; i++) {
    columns.push(randomColumn(numQubits));
  }
  return new Circuit({ numQubits, columns });
}

// History skips pushes equal to the current entry, so tests that push several random circuits
// must use mutually distinct ones.
function distinctCircuits(count) {
  const out = [];
  while (out.length < count) {
    const c = randomCircuit();
    if (!out.some((p) => p.isEqualTo(c))) out.push(c);
  }
  return out;
}

test('new History is empty: no undo/redo, size 0, current null', () => {
  const h = new History();
  strictEqual(h.size(), 0);
  strictEqual(h.current(), null);
  strictEqual(h.canUndo(), false);
  strictEqual(h.canRedo(), false);
  strictEqual(h.undo(), null);
  strictEqual(h.redo(), null);
});

test('push sets current and enables undo once a prior state exists', () => {
  const h = new History();
  const [a, b] = distinctCircuits(2);
  h.push(a);
  strictEqual(h.size(), 1);
  strictEqual(h.current(), a);
  strictEqual(h.canUndo(), false); // first state: nothing to undo to
  strictEqual(h.canRedo(), false);
  h.push(b);
  strictEqual(h.size(), 2);
  strictEqual(h.current(), b);
  strictEqual(h.canUndo(), true); // can undo back to a
  strictEqual(h.canRedo(), false);
});

test('undo moves back one step and returns previous circuit', () => {
  const h = new History();
  const [a, b] = distinctCircuits(2);
  h.push(a);
  h.push(b);
  strictEqual(h.current(), b);
  const prev = h.undo();
  strictEqual(prev, a);
  strictEqual(h.current(), a);
  strictEqual(h.canUndo(), false);
  strictEqual(h.canRedo(), true);
});

test('redo moves forward one step and returns next circuit', () => {
  const h = new History();
  const [a, b] = distinctCircuits(2);
  h.push(a);
  h.push(b);
  h.undo();
  const next = h.redo();
  strictEqual(next, b);
  strictEqual(h.current(), b);
  strictEqual(h.canRedo(), false);
  strictEqual(h.canUndo(), true);
});

test('undo at base returns null; redo at top returns null', () => {
  const h = new History();
  const [p, q, r] = distinctCircuits(3);
  h.push(p);
  strictEqual(h.undo(), null); // index 0 -> base
  strictEqual(h.canUndo(), false);
  h.push(q);
  h.push(r);
  h.undo();
  h.undo();
  strictEqual(h.undo(), null);
});

test('clear empties the history', () => {
  const h = new History();
  const [a, b] = distinctCircuits(2);
  h.push(a);
  h.push(b);
  h.clear();
  strictEqual(h.size(), 0);
  strictEqual(h.current(), null);
  strictEqual(h.canUndo(), false);
  strictEqual(h.canRedo(), false);
});

test('push after undo truncates the redo stack (linear stack)', () => {
  const h = new History();
  const [a, b, c] = distinctCircuits(3);
  h.push(a);
  h.push(b);
  h.push(c);
  strictEqual(h.size(), 3);
  strictEqual(h.current(), c);
  h.undo(); // back to b
  h.undo(); // back to a (base)
  h.push(c); // truncates b from the future
  strictEqual(h.size(), 2);
  strictEqual(h.current(), c);
  strictEqual(h.undo(), a);
  strictEqual(h.undo(), null);
});

test('undo/redo round-trip over 100 random circuits preserves isEqualTo', () => {
  const h = new History();
  const snapshots = [];
  for (let i = 0; i < 100; i++) {
    let circuit = randomCircuit();
    // History skips pushes equal to the current entry, so keep consecutive circuits distinct.
    while (i > 0 && circuit.isEqualTo(snapshots[i - 1])) circuit = randomCircuit();
    h.push(circuit);
    snapshots.push(circuit);
    strictEqual(h.size(), i + 1);
    strictEqual(h.current(), circuit);
  }

  // After 100 pushes, index = 99 (current is snapshots[99]).
  // Undo returns the previous state, so 99 undos yield snapshots[98]..snapshots[0],
  // then the 100th undo returns null (at the base).
  for (let k = 1; k <= 99; k++) {
    const restored = h.undo();
    ok(restored !== null, `undo #${k} returned null`);
    strictEqual(restored.isEqualTo(snapshots[99 - k]), true, `undo #${k} mismatch`);
  }
  strictEqual(h.undo(), null, 'expected null undo at the base');
  strictEqual(h.current().isEqualTo(snapshots[0]), true, 'current should be the base after full undo');

  // Redo walks forward: snapshots[1]..snapshots[99], then null at the top.
  for (let k = 1; k <= 99; k++) {
    const restored = h.redo();
    ok(restored !== null, `redo #${k} returned null`);
    strictEqual(restored.isEqualTo(snapshots[k]), true, `redo #${k} mismatch`);
  }
  strictEqual(h.redo(), null, 'expected null redo at the top');
  strictEqual(h.current().isEqualTo(snapshots[99]), true, 'current should be the last state after full redo');
});

test('current stays on the last pushed circuit when no undo performed', () => {
  const h = new History();
  const circuits = [];
  for (let i = 0; i < 50; i++) {
    let c = randomCircuit();
    while (i > 0 && c.isEqualTo(circuits[i - 1])) c = randomCircuit();
    circuits.push(c);
    h.push(c);
  }
  strictEqual(h.current().isEqualTo(circuits[49]), true);
  strictEqual(h.size(), 50);
});

test('History.push throws on non-Circuit argument', () => {
  const h = new History();
  throws(() => h.push({}), { name: 'TypeError', message: /expects a Circuit/ });
  throws(() => h.push('not a circuit'), { name: 'TypeError', message: /expects a Circuit/ });
  throws(() => h.push(null), { name: 'TypeError', message: /expects a Circuit/ });
  throws(() => h.push(undefined), { name: 'TypeError', message: /expects a Circuit/ });
});

test('History.push ignores a circuit equal to the current one', () => {
  const h = new History();
  const a = new Circuit({ numQubits: 2, columns: [] });
  h.push(a);
  h.push(new Circuit({ numQubits: 2, columns: [] }));
  strictEqual(h.canUndo(), false);
  h.push(new Circuit({ numQubits: 3, columns: [] }));
  strictEqual(h.canUndo(), true);
});

test('History.reaches is true for the current and earlier entries only', () => {
  const h = new History();
  const a = new Circuit({ numQubits: 1, columns: [] });
  const b = new Circuit({ numQubits: 2, columns: [] });
  const c = new Circuit({ numQubits: 3, columns: [] });
  h.push(a); h.push(b); h.push(c);
  strictEqual(h.reaches(c), true);
  h.undo();
  strictEqual(h.reaches(b), true);
  strictEqual(h.reaches(c), false, 'c is ahead of the current position');
  h.push(new Circuit({ numQubits: 4, columns: [] }));
  strictEqual(h.reaches(c), false, 'branching drops the redo tail');
});

// Reference model: stack array + index, with the same dedupe-on-top rule.
function runModelSequence(seed, opCount) {
  const rng = mulberry32(seed);
  const pick = (n) => Math.floor(rng() * n);
  const pool = [];
  while (pool.length < 6) {
    const c = randomCircuit();
    if (!pool.some((p) => p.isEqualTo(c))) pool.push(c);
  }
  const h = new History();
  let model = [];
  let idx = -1;
  const log = [];
  for (let op = 0; op < opCount; op += 1) {
    const r = rng();
    let name;
    let got;
    let want;
    if (r < 0.45) {
      const c = pool[pick(pool.length)];
      name = 'push';
      h.push(c);
      if (!(idx >= 0 && model[idx].isEqualTo(c))) {
        model = model.slice(0, idx + 1);
        model.push(c);
        idx = model.length - 1;
      }
    } else if (r < 0.7) {
      name = 'undo';
      got = h.undo();
      want = idx > 0 ? model[--idx] : null;
    } else if (r < 0.95) {
      name = 'redo';
      got = h.redo();
      want = idx < model.length - 1 ? model[++idx] : null;
    } else {
      name = 'clear';
      h.clear();
      model = [];
      idx = -1;
    }
    log.push(name);
    const where = `seed ${seed} op ${op} (${log.slice(-6).join(',')})`;
    if (name === 'undo' || name === 'redo') {
      if (want === null) strictEqual(got, null, where);
      else ok(got !== null && got.isEqualTo(want), where);
    }
    strictEqual(h.size(), model.length, `size: ${where}`);
    strictEqual(h.canUndo(), idx > 0, `canUndo: ${where}`);
    strictEqual(h.canRedo(), idx < model.length - 1, `canRedo: ${where}`);
    const cur = h.current();
    if (idx < 0) strictEqual(cur, null, `current: ${where}`);
    else ok(cur !== null && cur.isEqualTo(model[idx]), `current: ${where}`);
  }
}

test('seeded 100-op interleaved push/undo/redo/clear sequences match a model stack', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    runModelSequence(seed, 100);
  }
});

test('push after undo discards the redo branch (model-checked, seeded)', () => {
  const [a, b, c, d] = distinctCircuits(4);
  const h = new History();
  h.push(a);
  h.push(b);
  h.push(c);
  h.undo();
  h.undo();
  h.push(d);
  strictEqual(h.size(), 2);
  strictEqual(h.canRedo(), false);
  ok(h.current().isEqualTo(d));
  ok(h.undo().isEqualTo(a));
});
