import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { STORAGE_KEYS, STORAGE_PREFIX, migrateStorage } from '../../../src/ui/shell/_storageKeys.js';

function memory(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); },
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
  };
}

test('every key starts with the simqc. prefix and ends in a version', () => {
  for (const [name, key] of Object.entries(STORAGE_KEYS)) {
    ok(key.startsWith(STORAGE_PREFIX), name);
    ok(/\.v\d+\.?$/.test(key), `${name} ${key}`);
  }
  strictEqual(new Set(Object.values(STORAGE_KEYS)).size, Object.keys(STORAGE_KEYS).length, 'keys are unique');
});

test('migration moves every legacy key once and never overwrites a newer value', () => {
  const store = memory({
    'simqc.layout.auto.v2': 'L', 'simqc-layout-v1': 'old', 'simqc-subcircuits-v1': 'S', 'simqc.theme': 'light', 'simqc-ribbon-v1': 'bloch',
    'simqc.welcome.startup': '0', 'simqc-ai-model': 'm', 'simqc.walkthrough.first': '{"index":1}', 'simqc.breakpoints.index.v1': '[]',
    [STORAGE_KEYS.ribbon]: 'kept',
  });
  strictEqual(migrateStorage(store), true);
  strictEqual(store.getItem(STORAGE_KEYS.layout), 'L');
  strictEqual(store.getItem(STORAGE_KEYS.subcircuits), 'S');
  strictEqual(store.getItem(STORAGE_KEYS.theme), 'light');
  strictEqual(store.getItem(STORAGE_KEYS.ribbon), 'kept');
  strictEqual(store.getItem(STORAGE_KEYS.welcome), '0');
  strictEqual(store.getItem(STORAGE_KEYS.aiModel), 'm');
  strictEqual(store.getItem(STORAGE_KEYS.walkthroughPrefix + 'first'), '{"index":1}');
  for (const old of ['simqc.layout.auto.v2', 'simqc-layout-v1', 'simqc-subcircuits-v1', 'simqc.theme', 'simqc-ribbon-v1', 'simqc.welcome.startup', 'simqc-ai-model', 'simqc.walkthrough.first']) strictEqual(store.getItem(old), null, old);
  store.setItem('simqc-ai-model', 'late');
  strictEqual(migrateStorage(store), false, 'runs once');
  strictEqual(store.getItem('simqc-ai-model'), 'late');
});

test('the old single saved circuit becomes the first entry of the circuits list', () => {
  const circuit = JSON.stringify({ format: 'simqc-circuit', numQubits: 3, columns: [] });
  const store = memory({ 'simqc-circuit-v1': JSON.stringify({ circuit, numQubits: 3 }) });
  migrateStorage(store);
  const items = JSON.parse(store.getItem(STORAGE_KEYS.circuits));
  deepStrictEqual(items.map((i) => [i.name, i.qubits, i.circuit]), [['Saved circuit', 3, circuit]]);
  strictEqual(store.getItem('simqc-circuit-v1'), null);
});

test('unusable storage is tolerated', () => {
  strictEqual(migrateStorage(null), false);
  strictEqual(migrateStorage({ getItem() { throw new Error('blocked'); } }), false);
  const store = memory({ 'simqc-circuit-v1': '{bad' });
  strictEqual(migrateStorage(store), true);
  strictEqual(store.getItem(STORAGE_KEYS.circuits), null);
});

test('index.html inline script only reads localStorage keys that STORAGE_KEYS defines', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
  const used = [...html.matchAll(/getItem\('(simqc\.[^']+)'\)/g)].map((m) => m[1]);
  ok(used.length > 0);
  for (const k of used) ok(Object.values(STORAGE_KEYS).includes(k), k);
});

test('the live breakpoint index survives migration', () => {
  const store = memory({ [STORAGE_KEYS.breakpointsIndex]: '["a"]' });
  migrateStorage(store);
  strictEqual(store.getItem(STORAGE_KEYS.breakpointsIndex), '["a"]');
});
