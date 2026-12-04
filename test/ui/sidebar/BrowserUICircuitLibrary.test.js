import { test, beforeEach } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { BrowserUICircuitLibrary } from '../../../src/ui/sidebar/BrowserUICircuitLibrary.js';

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
  const lib = BrowserUICircuitLibrary(app);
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
  const lib = BrowserUICircuitLibrary(app);
  env.confirms.push(true);
  env.prompts.push('Kept');
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  deepStrictEqual(app.entries.map((e) => e.label), ['Kept']);
  strictEqual(el('doc-name').textContent, '— Untitled');
});

test('New Circuit discards unsaved work when the user picks discard', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.confirms.push(false);
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  strictEqual(app.entries.length, 0);
});

test('New Circuit is cancelled when the name prompt is cancelled', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.confirms.push(true);
  env.prompts.push(null);
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 2);
});

test('empty circuits never prompt before New Circuit', async () => {
  const app = fakeApp(new Circuit({ numQubits: 2, columns: [] }));
  const lib = BrowserUICircuitLibrary(app);
  ok(!lib.isDirty());
  await lib.newCircuit();
  strictEqual(env.confirms.length, 0);
});

test('double-clicking a saved entry opens it for editing and later saves overwrite it', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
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
  const lib = BrowserUICircuitLibrary(app);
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
  BrowserUICircuitLibrary(app);
  deepStrictEqual(app.entries.map((e) => e.label), ['Old']);
});

function epochApp(initial) {
  const app = fakeApp(initial);
  app.documentEpoch = 0;
  const { deserialize, newCircuit } = app;
  app.deserialize = (json) => { const r = deserialize.call(app, json); app.documentEpoch += 1; return r; };
  app.newCircuit = (n) => { const r = newCircuit.call(app, n); app.documentEpoch += 1; return r; };
  return app;
}

function openSaved(app, lib, name) {
  const target = { dataset: { name: `user:${name}` } };
  el('gate-palette').fire('dblclick', { target: { closest: () => target } });
  return flush();
}

test('Ctrl+S after the circuit was replaced from outside asks for a name instead of overwriting', async () => {
  const app = epochApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('Pair');
  await lib.save();
  await lib.newCircuit();
  await openSaved(app, lib, 'Pair');
  strictEqual(el('doc-name').textContent, '— Pair');
  // An import / share link / AI build replaces the whole document.
  app.deserialize(Serializer.toJson(bell(3)));
  env.prompts.push('Other');
  await lib.save();
  strictEqual(env.prompts.length, 0, 'the name prompt was consumed, so save() asked for a name');
  const items = JSON.parse(env.storage.get('simqc-subcircuits-v1'));
  deepStrictEqual(items.map((it) => it.name).sort(), ['Other', 'Pair']);
  const pair = items.find((it) => it.name === 'Pair');
  strictEqual(JSON.parse(pair.circuit).numQubits, 2, 'Pair is untouched');
});

test('undoing back past the opened document detaches it from its library name', async () => {
  const app = epochApp(bell());
  app.reach = true;
  app.historyReaches = () => app.reach;
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('Pair');
  await lib.save();
  await lib.newCircuit();
  await openSaved(app, lib, 'Pair');
  strictEqual(el('doc-name').textContent, '— Pair');
  app.reach = false;
  lib.updateLabel();
  strictEqual(el('doc-name').textContent.startsWith('— Untitled'), true);
});
