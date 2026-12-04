import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { gateCatalog } from '../../../src/editor/gatePalette.js';
import { Interaction } from '../../../src/editor/Interaction.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs during simulation.
import '../../../src/main.js';

function makeElement() {
  const el = {
    textContent: '', className: '', style: {}, dataset: {},
    appendChild(child) { return child; },
    addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
  return el;
}

globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

class MockInspector {
  constructor(stepTrace) { this._stepTrace = stepTrace; }
}

function buildApp() {
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  const statusEl = makeElement();
  const interaction = new Interaction();
  const app = new AppController({
    history: new History(), interaction, catalog: gateCatalog(), theme: null,
    Inspector: MockInspector,
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl,
  });
  return { app, canvasEl, paletteEl, inspectorEl, codeEl, statusEl, interaction };
}

test('structure: resetCircuit creates a 2-qubit empty circuit', () => {
  const { app, statusEl } = buildApp();
  strictEqual(app.numQubits, 2);
  strictEqual(app.currentCircuit.columns.length, 0);
  strictEqual(statusEl.textContent, '', 'reset clears the status line');
});

test('structure: newCircuit creates a circuit with specified qubits', () => {
  const { app } = buildApp();
  const result = app.newCircuit(3);
  strictEqual(result.conflict, false);
  strictEqual(app.numQubits, 3);
  strictEqual(app.currentCircuit.columns.length, 0);
});

test('structure: newCircuit rejects qubit limit exceeded', () => {
  const { app, statusEl } = buildApp();
  const result = app.newCircuit(21);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'qubit limit exceeded');
  strictEqual(app.numQubits, 2, 'state must not be mutated on rejected newCircuit');
  ok(statusEl.textContent.includes('exceeds browser limit'));
});

test('structure: addQubitRow adds a row', () => {
  const { app } = buildApp();
  const result = app.addQubitRow();
  strictEqual(result.conflict, false);
  strictEqual(app.numQubits, 3);
});

test('structure: removeQubitRow removes a row', () => {
  const { app } = buildApp();
  app.addQubitRow();
  const result = app.removeQubitRow(2);
  strictEqual(result.conflict, false);
  strictEqual(app.numQubits, 2);
});

test('structure: removeQubitRow rejects invalid row', () => {
  const { app, statusEl } = buildApp();
  const result = app.removeQubitRow(5);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'invalid-coordinate');
});

test('structure: removeQubitRow rejects row with gate', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.removeQubitRow(0);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'gate exists on row');
});

test('structure: addColumn adds an empty column', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.addColumn();
  strictEqual(result.conflict, false);
  strictEqual(app.currentCircuit.columns.length, 2);
  strictEqual(app.currentCircuit.columns[1].gates.length, 0);
});

test('structure: removeColumn removes a column', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.addColumn();
  const result = app.removeColumn(1);
  strictEqual(result.conflict, false);
  strictEqual(app.currentCircuit.columns.length, 1);
});

test('structure: removeColumn rejects invalid column', () => {
  const { app, statusEl } = buildApp();
  const result = app.removeColumn(5);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'invalid-coordinate');
});

test('structure: clearCircuit clears all columns', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'CNOT');
  const result = app.clearCircuit();
  strictEqual(result.conflict, false);
  strictEqual(app.currentCircuit.columns.length, 0);
  strictEqual(app.numQubits, 2);
});

test('structure: adding a row keeps the AI builder / I/O analyzer qubit counts in step', () => {
  const { app } = buildApp();
  const seen = [];
  app._aiBuilder = { numQubits: app.numQubits, setNumQubits(n) { this.numQubits = n; seen.push(['ai', n]); } };
  app._ioAnalyzer = { numQubits: app.numQubits, setNumQubits(n) { this.numQubits = n; seen.push(['io', n]); } };
  app.addQubitRow();
  strictEqual(app._aiBuilder.numQubits, app.numQubits);
  strictEqual(app._ioAnalyzer.numQubits, app.numQubits);
});

test('structure: onRender/onInspector/onCode keep every registered listener', () => {
  const { app } = buildApp();
  let a = 0; let b = 0;
  app.onCode(() => { a += 1; });
  app.onCode(() => { b += 1; });
  app.notify();
  ok(a >= 1 && b >= 1, 'both code listeners fire');
});

test('structure: the size advisory is reported once per tier crossing, not on every edit', () => {
  const { app } = buildApp();
  const messages = [];
  app.onStatus((msg) => messages.push(msg));
  const advisories = () => messages.filter((m) => m.startsWith('Advisory'));
  app.resetCircuit(12);
  strictEqual(advisories().length, 0, 'dense range has no advisory');
  app.addQubitRow();
  strictEqual(advisories().length, 1);
  ok(advisories()[0].startsWith('Advisory: 13 qubits'));
  app.addQubitRow();
  strictEqual(advisories().length, 1, '14 qubits stays in the same tier');
  app.addQubitRow();
  strictEqual(advisories().length, 2);
  ok(advisories()[1].startsWith('Advisory: 15 qubits'));
  app.removeQubitRow(app.numQubits - 1);
  app.removeQubitRow(app.numQubits - 1);
  app.removeQubitRow(app.numQubits - 1);
  strictEqual(app.numQubits, 12);
  ok(messages.some((m) => m.startsWith('Back within the dense limit of 12 qubits')));
});
