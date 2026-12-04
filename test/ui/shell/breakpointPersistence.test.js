import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { breakpointPersistence } from '../../../src/ui/shell/breakpointPersistence.js';
import { circuitKey } from '../../../src/ui/shell/_breakpointStore.js';

const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
function fakeApp(text) {
  const app = {
    currentCircuit: {}, text, state: { steps: [], conditions: [] },
    serialize: () => app.text,
    exportBreakpointState: () => app.state,
    importBreakpointState: (d) => { app.state = d; },
  };
  return app;
}

test('sync saves changes once and restore reapplies them for the same circuit', () => {
  const storage = memory();
  const a = fakeApp('circuit-A');
  const first = breakpointPersistence(a, storage);
  strictEqual(first.sync(), false, 'nothing to save yet');
  a.state = { steps: [{ step: 1, enabled: true }], conditions: [] };
  strictEqual(first.sync(), true);
  strictEqual(first.sync(), false, 'unchanged');

  const b = fakeApp('circuit-A');
  strictEqual(breakpointPersistence(b, storage).restore(), true);
  deepStrictEqual(b.state, a.state);
});

test('a different circuit does not see another circuit\'s breakpoints', () => {
  const storage = memory();
  const a = fakeApp('circuit-A');
  a.state = { steps: [{ step: 1, enabled: true }], conditions: [] };
  breakpointPersistence(a, storage).sync();
  const other = fakeApp('circuit-B');
  strictEqual(breakpointPersistence(other, storage).restore(), false);
  ok(other.state.steps.length === 0);
});

test('no circuit means no work', () => {
  const app = fakeApp('x');
  app.currentCircuit = null;
  const p = breakpointPersistence(app, memory());
  strictEqual(p.restore(), false);
  strictEqual(p.sync(), false);
});

test('a corrupt stored element is ignored instead of aborting restore', () => {
  const storage = memory();
  const a = fakeApp('circuit-A');
  const key = breakpointPersistence(a, memory());
  storage.setItem('simqc.breakpoints.v1.' + circuitKey('circuit-A'), JSON.stringify({ steps: [null, { step: 1 }], conditions: [null] }));
  const b = fakeApp('circuit-A');
  strictEqual(breakpointPersistence(b, storage).restore(), true);
  deepStrictEqual(b.state, { steps: [{ step: 1 }], conditions: [] });
  b.importBreakpointState = () => { throw new TypeError('boom'); };
  strictEqual(breakpointPersistence(b, storage).restore(), false, 'a throwing import is contained');
  ok(key);
});

test('edits replace the key they created instead of piling up entries', () => {
  const storage = memory();
  const a = fakeApp('v0');
  const p = breakpointPersistence(a, storage);
  a.state = { steps: [{ step: 1, enabled: true }], conditions: [] };
  p.sync();
  for (let i = 1; i <= 5; i++) { a.text = 'v' + i; a.currentCircuit = {}; p.sync(); }
  const index = JSON.parse(storage.getItem('simqc.breakpoints.index.v1'));
  strictEqual(index.length, 1);
});

test('a new document epoch reloads that circuit\'s saved breakpoints', () => {
  const storage = memory();
  const a = fakeApp('circuit-A');
  a.state = { steps: [{ step: 2, enabled: true }], conditions: [] };
  breakpointPersistence(a, storage).sync();
  const app = fakeApp('circuit-B');
  app.documentEpoch = 0;
  const p = breakpointPersistence(app, storage);
  app.text = 'circuit-A'; app.currentCircuit = {}; app.documentEpoch = 1;
  p.sync();
  deepStrictEqual(app.state, a.state);
});
