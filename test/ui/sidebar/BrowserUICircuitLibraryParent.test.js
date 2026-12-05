// Parent-document bookkeeping around subcircuit edits (split from BrowserUICircuitLibrary.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { BrowserUICircuitLibrary } from '../../../src/ui/sidebar/BrowserUICircuitLibrary.js';

const storage = new Map();
const node = () => ({ textContent: '', value: '', style: {}, dataset: {}, addEventListener() {} });
globalThis.localStorage = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => { storage.set(k, String(v)); }, removeItem: (k) => { storage.delete(k); } };
globalThis.window = { addEventListener() {}, confirm: () => true, prompt: () => 'Main' };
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
