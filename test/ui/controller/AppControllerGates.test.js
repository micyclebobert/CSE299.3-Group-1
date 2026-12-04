import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Serializer } from '../../../src/circuit/Serializer.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs during simulation.
import '../../../src/_main.js';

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

test('gates: serialize then deserialize round-trips via isEqualTo', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'CNOT');
  const json = app.serialize();
  ok(typeof json === 'string' && json.length > 0);
  const app2 = new AppController({
    history: new History(),
    interaction: new Interaction(),
    catalog: gateCatalog(),
    theme: null,
    Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(),
    codeEl: makeElement(), statusEl: makeElement(),
  });
  const result = app2.deserialize(json);
  strictEqual(result.ok, true);
  ok(app.currentCircuit.isEqualTo(app2.currentCircuit));
  strictEqual(app2.numQubits, 2);
});

test('gates: deserialize invalid JSON returns ok false', () => {
  const { app, statusEl } = buildApp();
  const result = app.deserialize('not json');
  strictEqual(result.ok, false);
  ok(typeof result.error === 'string');
  ok(statusEl.textContent.includes('Import failed'));
});

test('gates: deserialize rejects 21-qubit circuit without mutating state', () => {
  const { app, statusEl } = buildApp();
  strictEqual(app.numQubits, 2);
  const circuit = new Circuit({ numQubits: 21, columns: [] });
  const json = Serializer.toJson(circuit);
  const result = app.deserialize(json);
  strictEqual(result.ok, false);
  strictEqual(result.error, 'qubit limit exceeded');
  ok(statusEl.textContent.includes('qubit limit exceeded'));
  strictEqual(app.numQubits, 2, 'state must not be mutated on rejected import');
});

test('gates: deserialize rejects 24-qubit circuit without mutating state', () => {
  const { app } = buildApp();
  const circuit = new Circuit({ numQubits: 24, columns: [] });
  const json = Serializer.toJson(circuit);
  const result = app.deserialize(json);
  strictEqual(result.ok, false);
  strictEqual(result.error, 'qubit limit exceeded');
  strictEqual(app.numQubits, 2, 'state must not be mutated on rejected import');
});

test('gates: deserialize accepts 20-qubit circuit and reports the advisory to Output', () => {
  const { app } = buildApp();
  const messages = [];
  app.onStatus((msg) => messages.push(msg));
  const circuit = new Circuit({ numQubits: 20, columns: [] });
  const json = Serializer.toJson(circuit);
  const result = app.deserialize(json);
  strictEqual(result.ok, true);
  strictEqual(app.numQubits, 20);
  ok(messages.some((m) => m.startsWith('Advisory: 20 qubits')), 'advisory should be reported for 20 qubits');
});

test('gates: deserialize accepts 15-qubit circuit and reports the advisory to Output', () => {
  const { app } = buildApp();
  const messages = [];
  app.onStatus((msg) => messages.push(msg));
  const circuit = new Circuit({ numQubits: 15, columns: [] });
  const json = Serializer.toJson(circuit);
  const result = app.deserialize(json);
  strictEqual(result.ok, true);
  strictEqual(app.numQubits, 15);
  ok(messages.some((m) => m.startsWith('Advisory: 15 qubits')), 'advisory should be reported for 15 qubits');
});

test('gates: applyCircuit rejects 21-qubit circuit without mutating state', () => {
  const { app, statusEl } = buildApp();
  strictEqual(app.numQubits, 2);
  const circuit = new Circuit({ numQubits: 21, columns: [] });
  const result = app.applyCircuit(circuit);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'qubit limit exceeded');
  ok(statusEl.textContent.includes('qubit limit exceeded'));
  strictEqual(app.numQubits, 2, 'state must not be mutated on rejected apply');
});

test('gates: applyCircuit rejects 24-qubit circuit without mutating state', () => {
  const { app } = buildApp();
  const circuit = new Circuit({ numQubits: 24, columns: [] });
  const result = app.applyCircuit(circuit);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'qubit limit exceeded');
  strictEqual(app.numQubits, 2, 'state must not be mutated on rejected apply');
});

test('gates: applyCircuit accepts 20-qubit circuit and reports the advisory to Output', () => {
  const { app } = buildApp();
  const messages = [];
  app.onStatus((msg) => messages.push(msg));
  const circuit = new Circuit({ numQubits: 20, columns: [] });
  const result = app.applyCircuit(circuit);
  strictEqual(result.conflict, false);
  strictEqual(app.numQubits, 20);
  ok(messages.some((m) => m.startsWith('Advisory: 20 qubits')), 'advisory should be reported for 20 qubits');
});

test('gates: applyCircuit accepts 15-qubit circuit and reports the advisory to Output', () => {
  const { app } = buildApp();
  const messages = [];
  app.onStatus((msg) => messages.push(msg));
  const circuit = new Circuit({ numQubits: 15, columns: [] });
  const result = app.applyCircuit(circuit);
  strictEqual(result.conflict, false);
  strictEqual(app.numQubits, 15);
  ok(messages.some((m) => m.startsWith('Advisory: 15 qubits')), 'advisory should be reported for 15 qubits');
});

test('gates: setGateParameter sets theta on Rx gate', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'Rx');
  const result = app.setGateParameter(0, 0, 1.5707963267948966);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.name, 'Rx');
  ok(Math.abs(gate.thetaRad - 1.5707963267948966) < 1e-9);
});

test('gates: setGateParameter rejects non-parameterized gate', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.setGateParameter(0, 0, 0.5);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'not parameterized');
  ok(statusEl.textContent.includes('not parameterized'));
});

test('gates: setGateParameter rejects out-of-range theta', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'Rx');
  const result = app.setGateParameter(0, 0, 100);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'parameter out of range');
  ok(statusEl.textContent.includes('outside allowed range'));
});

test('gates: setGateParameter supports useDegrees conversion', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'Rx');
  const result = app.setGateParameter(0, 0, 90, true);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  ok(Math.abs(gate.thetaRad - Math.PI / 2) < 1e-9);
});

test('gates: toggleControl adds a control to a gate', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.toggleControl(0, 0, 1);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 1);
  strictEqual(gate.controls[0].on, true);
});

test('gates: toggleControl removes an existing control', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.toggleControl(0, 0, 1);
  const result = app.toggleControl(0, 0, 1);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.controls.length, 0);
});

test('gates: toggleControl rejects target row as control', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.toggleControl(0, 0, 0);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'invalid-coordinate');
});

test('gates: toggleAntiControl adds an anti-control', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.toggleAntiControl(0, 0, 1);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 1);
  strictEqual(gate.controls[0].on, false);
});

test('gates: toggleAntiControl removes an existing anti-control', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.toggleAntiControl(0, 0, 1);
  const result = app.toggleAntiControl(0, 0, 1);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.controls.length, 0);
});

test('gates: setControlCount sets number of controls', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.setControlCount(0, 0, 1);
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.controls.length, 1);
});

test('gates: setControlCount rejects insufficient rows', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.setControlCount(0, 0, 2);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'insufficient-arity');
});

test('gates: replaceGate replaces H with CNOT', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.replaceGate(0, 0, 'CNOT');
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.name, 'CNOT');
  strictEqual(gate.target, 0);
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 1);
});

test('gates: replaceGate rejects unknown gate', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const result = app.replaceGate(0, 0, 'UnknownGate');
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'unknown-gate');
});

test('gates: property edits replace the column instead of inserting a new one', () => {
  const edits = [
    (app) => app.setGateParameter(0, 0, 0.5),
    (app) => app.toggleControl(0, 0, 1),
    (app) => app.toggleAntiControl(0, 0, 1),
    (app) => app.setControlCount(0, 0, 1),
    (app) => app.replaceGate(0, 0, 'Ry'),
  ];
  for (const edit of edits) {
    const { app } = buildApp();
    app.placeGateAt(0, 0, 'Rx');
    const before = app.currentCircuit.columns.length;
    strictEqual(edit(app).conflict, false);
    strictEqual(app.currentCircuit.columns.length, before);
  }
});

test('gates: setControlCount keeps existing anti-controls', () => {
  const { app } = buildApp();
  app.resetCircuit(4);
  app.placeGateAt(0, 1, 'X');
  strictEqual(app.toggleAntiControl(0, 1, 3).conflict, false);
  strictEqual(app.setControlCount(0, 1, 1).conflict, false);
  const controls = app.currentCircuit.columns[0].gates[0].controls;
  strictEqual(controls.some((c) => c.row === 3 && c.on === false), true);
  strictEqual(controls.filter((c) => c.on === true).length, 1);
  strictEqual(app.setControlCount(0, 1, 0).conflict, false);
  const after = app.currentCircuit.columns[0].gates[0].controls;
  strictEqual(after.length, 1);
  strictEqual(after[0].on, false);
});

test('gates: setGateTarget2 moves the second target to the chosen row', () => {
  const { app } = buildApp();
  app.resetCircuit(4);
  app.placeGateAt(0, 0, 'SWAP');
  strictEqual(app.setGateTarget2(0, 0, 3).conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.target2, 3);
  strictEqual(app.currentCircuit.columns.length, 1);
});

test('gates: setGateTarget2 rejects the target row, out-of-range rows and gates without target2', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeGateAt(0, 0, 'SWAP');
  strictEqual(app.setGateTarget2(0, 0, 0).conflict, true);
  strictEqual(app.setGateTarget2(0, 0, 3).conflict, true);
  app.placeGateAt(1, 0, 'H');
  strictEqual(app.setGateTarget2(1, 0, 1).conflict, true);
});

test('gates: failed import (unknown gate, Rx without theta) keeps the current circuit', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const before = app.serialize();
  const doc = (gate) => JSON.stringify({ format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: 2, columns: [[gate]] });
  for (const gate of [{ gate: 'Foo', target: 0 }, { gate: 'Rx', target: 0 }]) {
    const result = app.deserialize(doc(gate));
    strictEqual(result.ok, false);
    strictEqual(app.serialize(), before);
  }
  strictEqual(app.deserialize(doc({ gate: 'Rx', target: 0, thetaRad: 0.5 })).ok, true);
});

test('gates: applyCircuit refuses an unregistered gate without changing the circuit', () => {
  const { app } = buildApp();
  const before = app.serialize();
  const bad = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'Foo', target: 0 })] })] });
  strictEqual(app.applyCircuit(bad).conflict, true);
  strictEqual(app.serialize(), before);
});
