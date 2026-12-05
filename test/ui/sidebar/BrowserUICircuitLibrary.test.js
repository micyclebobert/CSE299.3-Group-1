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
  await lib.saveSubcircuit();
  strictEqual(app.entries.length, 1);
  strictEqual(app.entries[0].label, 'My Bell');
  ok(env.storage.get('simqc.subcircuits.v1').includes('My Bell'));
  ok(!lib.isDirty());
  strictEqual(el('doc-name').textContent, '— My Bell');
});

test('saving notifies onRelabel so the document tab can pick up the new name', async () => {
  const app = fakeApp(bell());
  let calls = 0;
  const lib = BrowserUICircuitLibrary(app, { onRelabel: () => { calls += 1; } });
  const before = calls;
  env.prompts.push('Relabeled');
  await lib.saveSubcircuit();
  ok(calls > before);
});

test('New Circuit on unsaved work saves when the user picks save', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.confirms.push(true);
  env.prompts.push('Kept');
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  deepStrictEqual(lib.listCircuits().map((c) => c.name), ['Kept']);
  deepStrictEqual(app.entries, [], 'the unsaved-work guard saves a circuit, not a subcircuit');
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
  await lib.saveSubcircuit();
  await lib.newCircuit();
  strictEqual(app.circuit.columns.length, 0);
  const target = { dataset: { name: 'user:Pair' } };
  el('gate-palette').fire('dblclick', { target: { closest: () => target } });
  await flush();
  ok(app.circuit.isEqualTo(bell()));
  strictEqual(el('doc-name').textContent, '— Pair');
  app.circuit = bell(3);
  ok(lib.isDirty());
  await lib.saveSubcircuit();
  strictEqual(env.prompts.length, 0);
  strictEqual(JSON.parse(JSON.parse(env.storage.get('simqc.subcircuits.v1'))[0].circuit).numQubits, 3);
});

test('right-clicking a saved entry deletes it after confirmation', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('Gone');
  await lib.saveSubcircuit();
  const target = { dataset: { name: 'user:Gone' } };
  let prevented = false;
  el('gate-palette').fire('contextmenu', { target: { closest: () => target }, preventDefault() { prevented = true; } });
  ok(prevented);
  strictEqual(app.entries.length, 0);
  strictEqual(el('doc-name').textContent, '— Untitled •');
});

test('saved library is restored on init', () => {
  env.storage.set('simqc.subcircuits.v1', JSON.stringify([{ name: 'Old', circuit: Serializer.toJson(bell()) }]));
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
  await lib.saveSubcircuit();
  await lib.newCircuit();
  await openSaved(app, lib, 'Pair');
  strictEqual(el('doc-name').textContent, '— Pair');
  // An import / share link / AI build replaces the whole document.
  app.deserialize(Serializer.toJson(bell(3)));
  env.prompts.push('Other');
  await lib.saveSubcircuit();
  strictEqual(env.prompts.length, 0, 'the name prompt was consumed, so save() asked for a name');
  const items = JSON.parse(env.storage.get('simqc.subcircuits.v1'));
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
  await lib.saveSubcircuit();
  await lib.newCircuit();
  await openSaved(app, lib, 'Pair');
  strictEqual(el('doc-name').textContent, '— Pair');
  app.reach = false;
  lib.updateLabel();
  strictEqual(el('doc-name').textContent.startsWith('— Untitled'), true);
});

const exampleOf = () => ({ id: 'bell', title: 'Bell pair', circuit: bell() });

test('New Circuit takes a qubit count and reports a replace', async () => {
  const opened = [];
  const app = fakeApp(new Circuit({ numQubits: 2, columns: [] }));
  const lib = BrowserUICircuitLibrary(app, { onOpened: (k, p) => opened.push([k, p]) });
  await lib.newCircuit(5);
  strictEqual(app.circuit.numQubits, 5);
  deepStrictEqual(opened, [['replace', null]]);
});

test('an example opens untouched (clean, titled), asks before replacing unsaved work', async () => {
  const opened = [];
  const app = fakeApp(new Circuit({ numQubits: 1, columns: [] }));
  const lib = BrowserUICircuitLibrary(app, { onOpened: (k) => opened.push(k) });
  strictEqual(await lib.openExample(exampleOf()), true);
  ok(!lib.isDirty());
  strictEqual(el('doc-name').textContent, '— Bell pair');
  deepStrictEqual(lib.documentInfo(), { name: 'Bell pair', dirty: false });
  app.circuit = new Circuit({ numQubits: 2, columns: [] });
  app.circuit = bell(3);
  ok(lib.isDirty());
  env.confirms.push(true);
  env.prompts.push(null); // user cancels the save prompt
  strictEqual(await lib.openExample(exampleOf()), false);
  strictEqual(app.circuit.numQubits, 3, 'unsaved work is kept');
  deepStrictEqual(opened, ['replace']);
});

test('subcircuit edit reports its parent and restore puts the parent back', async () => {
  const opened = [];
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app, { onOpened: (k, p) => opened.push([k, p]) });
  env.prompts.push('Pair');
  await lib.saveSubcircuit();
  app.circuit = bell(3);
  env.confirms.push(false); // discard the parent edits when opening Pair
  await lib.open('Pair');
  strictEqual(opened.length, 1);
  strictEqual(opened[0][0], 'child');
  strictEqual(opened[0][1].name, 'Pair');
  const parent = { name: null, json: Serializer.toJson(bell(3)) };
  strictEqual(lib.restore(parent), true);
  strictEqual(app.circuit.numQubits, 3);
  deepStrictEqual(lib.documentInfo().name, 'Untitled');
  deepStrictEqual(lib.listItems(), ['Pair']);
  env.confirms.push(false); // discard the restored parent edits
  await lib.open('Pair', { child: false });
  strictEqual(opened.at(-1)[0], 'replace');
});

test('restoring a parent after a child edit keeps its name and is not dirty', () => {
  const stale = bell();
  const box = new Gate({ subcircuit: 'S', target: 0, rowSpan: 2 });
  const parentCircuit = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [box] })], subcircuits: { S: stale } });
  const fresh = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] })] });
  env.storage.set('simqc.subcircuits.v1', JSON.stringify([
    { name: 'S', circuit: Serializer.toJson(fresh) },
    { name: 'P', circuit: Serializer.toJson(parentCircuit) },
  ]));
  const app = fakeApp(fresh);
  const lib = BrowserUICircuitLibrary(app);
  strictEqual(lib.restore({ name: 'P', json: Serializer.toJson(parentCircuit) }), true);
  strictEqual(lib.documentInfo().name, 'P');
  strictEqual(lib.documentInfo().dirty, false);
});

test('Save Circuit asks for a name once, stores a document (not a subcircuit) and later saves overwrite it', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('Doc');
  await lib.save();
  deepStrictEqual(lib.listCircuits().map((c) => [c.name, c.qubits]), [['Doc', 2]]);
  deepStrictEqual(app.entries, [], 'nothing is published to the Subcircuits palette');
  strictEqual(el('doc-name').textContent, '— Doc');
  ok(!lib.isDirty());
  app.circuit = bell(3);
  await lib.save();
  strictEqual(env.prompts.length, 0, 'no second prompt');
  deepStrictEqual(lib.listCircuits().map((c) => [c.name, c.qubits]), [['Doc', 3]]);
});

test('Save As always asks for a name and keeps both documents', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('One');
  await lib.save();
  env.prompts.push('Two');
  await lib.saveCircuitAs();
  deepStrictEqual(lib.listCircuits().map((c) => c.name).sort(), ['One', 'Two']);
  strictEqual(lib.currentName(), 'Two');
});

test('open, rename and delete a saved circuit; the list notifies listeners', async () => {
  const app = fakeApp(bell());
  const lib = BrowserUICircuitLibrary(app);
  let changes = 0;
  lib.onChange(() => { changes += 1; });
  env.prompts.push('Doc');
  await lib.save();
  app.circuit = new Circuit({ numQubits: 1, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
  env.confirms.push(false); // discard the unsaved one-qubit circuit
  strictEqual(await lib.openCircuit('Doc'), true);
  strictEqual(app.circuit.numQubits, 2);
  strictEqual(el('doc-name').textContent, '— Doc');
  env.prompts.push('Renamed');
  await lib.renameCircuit('Doc');
  deepStrictEqual(lib.listCircuits().map((c) => c.name), ['Renamed']);
  strictEqual(el('doc-name').textContent, '— Renamed');
  env.confirms.push(true);
  lib.deleteCircuit('Renamed');
  deepStrictEqual(lib.listCircuits(), []);
  ok(changes >= 3);
  strictEqual(await lib.openCircuit('Gone'), false);
});

test('Save as Subcircuit publishes to the palette and lists it with its qubit count', async () => {
  const app = fakeApp(bell(3));
  const lib = BrowserUICircuitLibrary(app);
  env.prompts.push('Sub');
  await lib.saveSubcircuit();
  deepStrictEqual(lib.listSubcircuits(), [{ name: 'Sub', qubits: 3 }]);
  deepStrictEqual(lib.listCircuits(), []);
});

test('promptName resolves the typed name or null, for Group into Subcircuit', async () => {
  const lib = BrowserUICircuitLibrary(fakeApp(bell()));
  env.prompts.push('Grouped');
  strictEqual(await lib.promptName('Group', 'Name', 'Group'), 'Grouped');
  env.prompts.push(null);
  strictEqual(await lib.promptName('Group', 'Name', 'Group'), null);
});

test('corrupted stored subcircuits are dropped when the library is read', () => {
  env.storage.set('simqc.subcircuits.v1', JSON.stringify([
    { name: 'bad', circuit: 'not json' },
    { name: 'good', circuit: Serializer.toJson(bell()) },
  ]));
  const app = fakeApp(bell());
  BrowserUICircuitLibrary(app);
  deepStrictEqual(app.entries.map((e) => e.subcircuitName), ['good']);
});

function groupedCircuit(rows = 2) {
  const def = new Circuit({ numQubits: rows, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
  return new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [new Gate({ subcircuit: 'Grp', target: 0, rowSpan: rows })] })], subcircuits: { Grp: def } });
}

test('a grouped subcircuit is published to the Library list and the palette', () => {
  const app = fakeApp(groupedCircuit());
  const lib = BrowserUICircuitLibrary(app);
  strictEqual(lib.publishGroup('Grp'), true);
  deepStrictEqual(lib.listItems(), ['Grp']);
  deepStrictEqual(lib.listSubcircuits(), [{ name: 'Grp', qubits: 2 }]);
  deepStrictEqual(app.entries.map((e) => e.name), ['user:Grp']);
  ok(env.storage.get('simqc.subcircuits.v1').includes('Grp'), 'persisted');
  strictEqual(lib.publishGroup('Missing'), false);
});

test('group names that are built-in or already in the Library are refused with a reason', () => {
  const app = fakeApp(groupedCircuit());
  const lib = BrowserUICircuitLibrary(app);
  ok(lib.groupNameProblem('') !== '' && /built-in/.test(lib.groupNameProblem('H')) && lib.groupNameProblem('Fresh') === '');
  lib.publishGroup('Grp');
  ok(/already in the Library/.test(lib.groupNameProblem('Grp')));
});

test('restoring a parent drops boxes of a subcircuit whose row count changed and says so', () => {
  const parent = groupedCircuit(2);
  const resized = bell(3);
  env.storage.set('simqc.subcircuits.v1', JSON.stringify([{ name: 'Grp', circuit: Serializer.toJson(resized) }]));
  const app = fakeApp(resized);
  const lib = BrowserUICircuitLibrary(app);
  strictEqual(lib.restore({ name: null, json: Serializer.toJson(parent) }), true);
  strictEqual(app.circuit.columns[0].gates.length + Object.keys(app.circuit.subcircuits).length, 0, 'the 2-row box and its definition are gone');
  ok(/Removed 1 subcircuit box/.test(app.status));
});
