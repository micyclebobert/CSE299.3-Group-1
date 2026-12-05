// Parent-document bookkeeping around subcircuit edits (split from BrowserUICircuitLibrary.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { layoutConflicts, widthTable } from '../../../src/circuit/_boxLayout.js';
import '../../../src/_main.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { BrowserUICircuitLibrary } from '../../../src/ui/sidebar/BrowserUICircuitLibrary.js';

const storage = new Map();
let promptName = 'Main';
const node = () => ({ textContent: '', value: '', style: {}, dataset: {}, addEventListener() {} });
globalThis.localStorage = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => { storage.set(k, String(v)); }, removeItem: (k) => { storage.delete(k); } };
globalThis.window = { addEventListener() {}, confirm: () => true, prompt: () => promptName };
globalThis.document = { getElementById: (id) => (id === 'save-dialog' ? null : node()), createElement: node, addEventListener() {} };

const bell = () => new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
function fakeApp(circuit) {
  return {
    circuit, status: '', numQubits: 2,
    get currentCircuit() { return this.circuit; },
    serialize() { return Serializer.toJson(this.circuit); },
    deserialize(json) { this.circuit = Serializer.fromJson(json); return { ok: true }; },
    setUserEntries() {}, setStatus(m) { this.status = m; },
  };
}

test('saving the parent through the open-subcircuit prompt keeps its name, and returning to it is clean', async () => {
  storage.clear();
  storage.set('simqc.subcircuits.v1', JSON.stringify([{ name: 'Pair', circuit: Serializer.toJson(bell()) }]));
  const app = fakeApp(bell());
  const opened = [];
  const lib = BrowserUICircuitLibrary(app, { onOpened: (kind, parent) => opened.push([kind, parent]) });
  ok(lib.isDirty());
  await lib.open('Pair');
  strictEqual(opened[0][1].docName, 'Main');
  strictEqual(opened[0][1].label, 'Main');
  strictEqual(lib.documentInfo().name, 'Pair');
  strictEqual(lib.restore(opened[0][1]), true);
  strictEqual(lib.documentInfo().name, 'Main');
  strictEqual(lib.documentInfo().dirty, false);
  await lib.open('Pair');
  strictEqual(opened.length, 2, 'opening again does not prompt to save again');
});

// Editing subcircuit A (3 -> 4 steps) while the parent document holds A expanded with a gate right after it.
const col = (...gates) => new GateColumn({ gates });
const pair = (n) => new Circuit({ numQubits: 2, columns: Array.from({ length: n }, (_, i) => col(new Gate({ name: i % 2 === 0 ? 'H' : 'X', target: i % 2 === 0 ? 0 : 1 }))) });
const parentDoc = () => new Circuit({
  numQubits: 3,
  columns: [col(new Gate({ subcircuit: 'A', target: 0, rowSpan: 2, expanded: true })), col(), col(), col(new Gate({ name: 'X', target: 1 }))],
  subcircuits: { A: pair(3) },
});
const widths = (c) => widthTable(c.subcircuits)('A');

async function editA(setup) {
  storage.clear();
  promptName = 'A';
  const app = fakeApp(pair(3));
  const lib = BrowserUICircuitLibrary(app);
  await lib.saveSubcircuit();
  const parents = [{ name: null, docName: 'Main', label: 'Main', json: Serializer.toJson(parentDoc()), savedJson: null }];
  lib.setParentsProvider(() => parents);
  setup(lib);
  app.circuit = pair(4);
  return { app, lib, parents };
}

test('saving a grown subcircuit resolves the parent through the chooser and reports it', async () => {
  const asked = [];
  const { app, lib, parents } = await editA((l) => l.setConflictChooser((r) => { asked.push(r); return { [r.instances[0].id]: 'shift' }; }));
  strictEqual(await lib.save(), undefined);
  strictEqual(asked.length, 1);
  strictEqual(asked[0].document, 'the circuit "Main"');
  const fixed = Serializer.fromJson(parents[0].json);
  strictEqual(widths(fixed), 4);
  strictEqual(layoutConflicts(fixed.columns, widthTable(fixed.subcircuits)).length, 0);
  ok(storage.get('simqc.subcircuits.v1').includes('"A"'));
  ok(app.status.includes('Saved "A"') && app.status.includes('Adjusted layout'), app.status);
});

test('cancelling the conflict dialog writes nothing and leaves the parent as it was', async () => {
  const { app, lib, parents } = await editA((l) => l.setConflictChooser(async () => null));
  const stored = storage.get('simqc.subcircuits.v1');
  const before = parents[0].json;
  await lib.save();
  strictEqual(app.status, 'Save cancelled; nothing was written.');
  strictEqual(storage.get('simqc.subcircuits.v1'), stored);
  strictEqual(parents[0].json, before);
});

test('without a chooser a conflicting save is refused with an explanation', async () => {
  const { app, lib, parents } = await editA(() => {});
  const stored = storage.get('simqc.subcircuits.v1');
  const before = parents[0].json;
  await lib.save();
  ok(app.status.includes('no conflict chooser'), app.status);
  strictEqual(storage.get('simqc.subcircuits.v1'), stored);
  strictEqual(parents[0].json, before);
});

test('a save that causes no conflict never asks', async () => {
  const { lib } = await editA((l) => l.setConflictChooser(() => { throw new Error('must not ask'); }));
  const app2 = fakeApp(pair(2));
  const lib2 = BrowserUICircuitLibrary(app2);
  lib2.setParentsProvider(() => [{ json: Serializer.toJson(parentDoc()), label: 'Main' }]);
  lib2.setConflictChooser(() => { throw new Error('must not ask'); });
  promptName = 'A';
  await lib2.saveSubcircuit();
  ok(app2.status.startsWith('Saved "A"'), app2.status);
  ok(lib);
});

test('restore and open refresh a stale grown definition and say what changed', async () => {
  const { app, lib } = await editA((l) => l.setConflictChooser(async () => ({ i0: 'shift' })));
  await lib.save();
  storage.set('simqc.subcircuits.v1', JSON.stringify([{ name: 'A', circuit: Serializer.toJson(pair(5)) }]));
  const lib2 = BrowserUICircuitLibrary(app);
  strictEqual(lib2.restore({ name: null, docName: 'Main', label: 'Main', json: Serializer.toJson(parentDoc()), savedJson: null }), true);
  ok(app.status.includes('Adjusted layout'), app.status);
  strictEqual(widths(app.circuit), 5);
});
