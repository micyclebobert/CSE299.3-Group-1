// Cell-level placement cases for AppController.placeGateFromCell (split from AppControllerPlacement.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction, snapCell } from '../../../src/editor/Interaction.js';
import { gridGeometry } from '../../../src/editor/gridGeometry.js';

import '../../../src/_main.js';

function makeElement() {
  return {
    textContent: '', className: '', style: {}, dataset: {},
    appendChild(child) { return child; },
    addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
}
globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

class MockInspector { constructor(stepTrace) { this._stepTrace = stepTrace; } }

function buildApp() {
  const statusEl = makeElement();
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl,
  });
  return { app, statusEl };
}
const entryOf = (app, name) => app.catalog.find((e) => e.name === name);

test('snap geometry: a cell centre maps back to its own column and row', () => {
  const { app } = buildApp();
  const entry = entryOf(app, 'H');
  for (const [column, row] of [[0, 0], [3, 1]]) {
    const { x, y } = gridGeometry.cellCenter(column, row);
    const cell = snapCell(x, y, gridGeometry.snap);
    strictEqual(cell.column, column);
    strictEqual(cell.row, row);
  }
  ok(entry);
});

test('placeGateFromCell conflicts on an occupied row', () => {
  const { app } = buildApp();
  const entry = entryOf(app, 'H');
  app.placeGateFromCell({ column: 0, row: 0 }, entry);
  strictEqual(app.currentCircuit.columns.length, 1);
  const result = app.placeGateFromCell({ column: 0, row: 0 }, entry);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'row occupied in column');
  strictEqual(app.currentCircuit.columns.length, 1);
});

test('placeGateFromCell conflicts on insufficient free rows (Toffoli on 2 qubits)', () => {
  const { app } = buildApp();
  const result = app.placeGateFromCell({ column: 0, row: 0 }, entryOf(app, 'Toffoli'));
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'insufficient free rows');
  strictEqual(app.currentCircuit.columns.length, 0);
});

test('placeGateFromCell rejects out-of-range cells with an Invalid status', () => {
  for (const cell of [{ column: -1, row: 0 }, { column: 0, row: 2 }]) {
    const { app, statusEl } = buildApp();
    const result = app.placeGateFromCell(cell, entryOf(app, 'H'));
    strictEqual(result.conflict, true);
    strictEqual(result.reason, 'coordinate out of range');
    strictEqual(app.currentCircuit.columns.length, 0);
    ok(statusEl.textContent.includes('Invalid'));
  }
});

test('placeGateFromCell appends at column === length', () => {
  const { app } = buildApp();
  const entry = entryOf(app, 'H');
  app.placeGateFromCell({ column: 0, row: 0 }, entry);
  const result = app.placeGateFromCell({ column: 1, row: 0 }, entry);
  strictEqual(result.conflict, false);
  strictEqual(app.currentCircuit.columns.length, 2);
  strictEqual(app.currentCircuit.columns[1].gates[0].target, 0);
});

test('moveGate accepts an empty destination column past the end of the circuit', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  const result = app.moveGate(0, 0, 5, 1);
  strictEqual(result.conflict, false);
  const gates = app.currentCircuit.columns.flatMap((c) => c.gates);
  strictEqual(gates.length, 1);
  strictEqual(gates[0].target, 1);
  strictEqual(app.moveGate(0, 0, -1, 1).conflict, true);
});
