import { test, beforeEach } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { initCircuitLibrary } from '../../src/ui/browser-ui-circuit-library.js';

const env = { elements: new Map(), storage: new Map(), confirms: [], prompts: [] };

function makeElement(id) {
  const listeners = new Map();
  return {
    id, textContent: '', value: '', style: {}, dataset: {},
    addEventListener(type, fn) { listeners.set(type, fn); },
    fire(type, ev) { const fn = listeners.get(type); return fn ? fn(ev) : undefined; },
  };
}

function el(id) {
  if (!env.elements.has(id)) env.elements.set(id, makeElement(id));
  return env.elements.get(id);
}

globalThis.localStorage = {
  getItem: (k) => (env.storage.has(k) ? env.storage.get(k) : null),
  setItem: (k, v) => { env.storage.set(k, String(v)); },
};
globalThis.window = {
  addEventListener() {},
  confirm: () => env.confirms.shift() ?? true,
  prompt: () => env.prompts.shift() ?? null,
};
globalThis.document = {
  getElementById: (id) => (id === 'save-dialog' ? null : el(id)),
  createElement: () => makeElement(''),
  addEventListener() {},
};

function bell(numQubits = 2) {
  return new Circuit({
    numQubits,
    columns: [
      new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
      new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
    ],
  });
}

function fakeApp(initial) {
  const app = {
    circuit: initial,
    entries: [],
    status: '',
    numQubits: initial.numQubits,
    get currentCircuit() { return this.circuit; },
    serialize() { return Serializer.toJson(this.circuit); },
    deserialize(json) { this.circuit = Serializer.fromJson(json); return { ok: true }; },
    newCircuit(n) { this.circuit = new Circuit({ numQubits: n, columns: [] }); return { conflict: false }; },
    setUserEntries(entries) { this.entries = entries; },
    setStatus(msg) { this.status = msg; },
  };
  return app;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  env.elements.clear();
  env.storage.clear();
  env.confirms.length = 0;
  env.prompts.length = 0;
});

test('save prompts for a name, stores the circuit, and publishes a palette entry', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  ok(lib.isDirty());
  strictEqual(el('doc-name').textContent, '— Untitled •');
  env.prompts.push('My Bell');
  await lib.save();
  strictEqual(app.entries.length, 1);
  strictEqual(app.entries[0].label, 'My Bell');
  ok(env.storage.get('simqc-subcircuits-v1').includes('My Bell'));
  ok(!lib.isDirty());
  strictEqual(el('doc-name').textContent, '— My Bell');
});

test('New Circuit on unsaved work saves when the user picks save', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  env.confirms.push(true);
  env.prompts.push('Kept');
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  deepStrictEqual(app.entries.map((e) => e.label), ['Kept']);
  strictEqual(el('doc-name').textContent, '— Untitled');
});

test('New Circuit discards unsaved work when the user picks discard', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  env.confirms.push(false);
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  strictEqual(app.entries.length, 0);
});

test('New Circuit is cancelled when the name prompt is cancelled', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  env.confirms.push(true);
  env.prompts.push(null);
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 2);
});

test('empty circuits never prompt before New Circuit', async () => {
  const app = fakeApp(new Circuit({ numQubits: 2, columns: [] }));
  const lib = initCircuitLibrary(app);
  ok(!lib.isDirty());
  await lib.newCircuit();
  strictEqual(env.confirms.length, 0);
});

test('double-clicking a saved entry opens it for editing and later saves overwrite it', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  env.prompts.push('Pair');
  await lib.save();
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  const target = { dataset: { name: 'user:Pair' } };
  el('gate-palette').fire('dblclick', { target: { closest: () => target } });
  await flush();
  ok(app.circuit.isEqualTo(bell()));
  strictEqual(el('doc-name').textContent, '— Pair');
  app.circuit = bell(3);
  ok(lib.isDirty());
  await lib.save();
  strictEqual(env.prompts.length, 0);
  strictEqual(JSON.parse(JSON.parse(env.storage.get('simqc-subcircuits-v1'))[0].circuit).numQubits, 3);
});

test('right-clicking a saved entry deletes it after confirmation', async () => {
  const app = fakeApp(bell());
  const lib = initCircuitLibrary(app);
  env.prompts.push('Gone');
  await lib.save();
  const target = { dataset: { name: 'user:Gone' } };
  let prevented = false;
  el('gate-palette').fire('contextmenu', { target: { closest: () => target }, preventDefault() { prevented = true; } });
  ok(prevented);
  strictEqual(app.entries.length, 0);
  strictEqual(el('doc-name').textContent, '— Untitled •');
});

test('saved library is restored on init', () => {
  env.storage.set('simqc-subcircuits-v1', JSON.stringify([{ name: 'Old', circuit: Serializer.toJson(bell()) }]));
  const app = fakeApp(new Circuit({ numQubits: 2, columns: [] }));
  initCircuitLibrary(app);
  deepStrictEqual(app.entries.map((e) => e.label), ['Old']);
});
