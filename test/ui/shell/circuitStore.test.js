import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { circuitStore, parseCircuits, withRenamedCircuit } from '../../../src/ui/shell/circuitStore.js';
import { STORAGE_KEYS } from '../../../src/ui/shell/_storageKeys.js';

const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };

test('save lists newest first, overwrites by name and records qubits and time', () => {
  const store = circuitStore(memory(), { now: (() => { let t = 100; return () => ++t; })() });
  store.save('A', '{"a":1}', 2);
  store.save('B', '{"b":1}', 3);
  store.save('A', '{"a":2}', 4);
  deepStrictEqual(store.list().map((i) => [i.name, i.qubits]), [['A', 4], ['B', 3]]);
  strictEqual(store.get('A').circuit, '{"a":2}');
  strictEqual(store.get('A').savedAt > store.get('B').savedAt, true);
});

test('remove and rename; rename refuses a taken or missing name', () => {
  const store = circuitStore(memory());
  store.save('A', '{}', 1);
  store.save('B', '{}', 1);
  strictEqual(store.rename('A', 'B'), false);
  strictEqual(store.rename('Z', 'Y'), false);
  strictEqual(store.rename('A', 'C'), true);
  deepStrictEqual(store.list().map((i) => i.name).sort(), ['B', 'C']);
  store.remove('B');
  strictEqual(store.has('B'), false);
  strictEqual(withRenamedCircuit([{ name: 'A' }], 'A', 'A').length, 1);
});

test('corrupt or unavailable storage degrades to an empty list', () => {
  const bad = memory();
  bad.setItem(STORAGE_KEYS.circuits, '{oops');
  deepStrictEqual(circuitStore(bad).list(), []);
  deepStrictEqual(parseCircuits('[{"name":"x"},{"name":"ok","circuit":"{}"}]').map((i) => i.name), ['ok']);
  strictEqual(circuitStore(null).list().length, 0);
  strictEqual(circuitStore(null).save('A', '{}', 1), false);
});
