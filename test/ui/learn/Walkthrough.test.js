import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws } from 'assert';
import { Walkthrough } from '../../../src/ui/learn/Walkthrough.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
const def = () => ({ id: 'w', title: 'W', summary: 'done', steps: [
  { title: 'a', body: '', check: (ctx) => ctx.a === true },
  { title: 'b', body: '', check: (ctx) => ctx.b === true },
] });

test('notify records whether the step passed without advancing; next and skipStep move on', () => {
  const w = new Walkthrough(def());
  strictEqual(w.notify({ a: false }), false);
  strictEqual(w.passed, false);
  strictEqual(w.notify({ a: true, b: true }), true);
  strictEqual(w.passed, true);
  strictEqual(w.index, 0);
  w.next();
  strictEqual(w.index, 1);
  strictEqual(w.passed, false);
  strictEqual(w.skipStep(), true);
  strictEqual(w.done, true);
  strictEqual(w.current, null);
  strictEqual(w.notify({ a: true }), false);
});

test('a throwing check counts as not passed', () => {
  const w = new Walkthrough({ id: 't', title: 't', steps: [{ title: 'x', body: '', check: () => { throw new Error('boom'); } }] });
  strictEqual(w.notify({}), false);
  strictEqual(w.index, 0);
});

test('back, next, skip and restart move through steps', () => {
  const w = new Walkthrough(def());
  strictEqual(w.back(), false);
  w.next();
  strictEqual(w.index, 1);
  w.back();
  strictEqual(w.index, 0);
  w.next(); w.next();
  strictEqual(w.done, true);
  w.back();
  deepStrictEqual(w.progress(), { index: 1, total: 2, done: false });
  w.restart();
  strictEqual(w.index, 0);
});

test('progress persists across instances; finished walkthroughs replay on begin', () => {
  const storage = memory();
  const first = new Walkthrough(def(), { storage });
  first.next();
  strictEqual(new Walkthrough(def(), { storage }).index, 1);
  first.next();
  const again = new Walkthrough(def(), { storage });
  strictEqual(again.done, true);
  again.begin();
  strictEqual(again.index, 0);
  strictEqual(new Walkthrough(def(), { storage }).index, 0);
});

test('corrupt or out-of-range stored progress starts over; empty definitions are rejected', () => {
  const storage = memory();
  storage.setItem('simqc.walkthrough.v1.w', '{not json');
  strictEqual(new Walkthrough(def(), { storage }).index, 0);
  storage.setItem('simqc.walkthrough.v1.w', JSON.stringify({ index: 9 }));
  strictEqual(new Walkthrough(def(), { storage }).index, 0);
  throws(() => new Walkthrough({ id: 'x', title: 'x', steps: [] }), TypeError);
});
