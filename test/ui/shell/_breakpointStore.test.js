import { test } from 'node:test';
import { strictEqual, deepStrictEqual, notStrictEqual } from 'assert';
import { circuitKey, createBreakpointStore, MAX_CIRCUITS } from '../../../src/ui/shell/_breakpointStore.js';

const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const data = (step) => ({ steps: [{ step, enabled: true }], conditions: [] });

test('circuitKey is deterministic and sensitive to content', () => {
  strictEqual(circuitKey('abc'), circuitKey('abc'));
  notStrictEqual(circuitKey('abc'), circuitKey('abd'));
});

test('save then load round-trips; empty data removes the entry', () => {
  const storage = memory();
  const store = createBreakpointStore(storage);
  store.save('k', data(2));
  deepStrictEqual(store.load('k'), data(2));
  store.save('k', { steps: [], conditions: [] });
  strictEqual(store.load('k'), null);
});

test('load tolerates missing or corrupt values', () => {
  const storage = memory();
  const store = createBreakpointStore(storage);
  strictEqual(store.load('none'), null);
  storage.setItem('simqc.breakpoints.v1.bad', '{oops');
  strictEqual(store.load('bad'), null);
});

test('only the newest MAX_CIRCUITS circuits are kept', () => {
  const store = createBreakpointStore(memory());
  for (let i = 0; i <= MAX_CIRCUITS; i++) store.save(`c${i}`, data(i));
  strictEqual(store.load('c0'), null);
  deepStrictEqual(store.load(`c${MAX_CIRCUITS}`), data(MAX_CIRCUITS));
});

test('a throwing storage is a silent no-op', () => {
  const store = createBreakpointStore({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } });
  store.save('k', data(1));
  strictEqual(store.load('k'), null);
});
