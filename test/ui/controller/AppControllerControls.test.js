// Canvas control editing, nearest-free-row auto assignment, and conflict cells for AppController.
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';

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

function buildApp(qubits = 5) {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  app.resetCircuit(qubits);
  return app;
}
const entryOf = (app, name) => app.catalog.find((e) => e.name === name);
const gateAt = (app, column = 0) => app.currentCircuit.columns[column].gates[0];

test('placeGateFromCell puts Toffoli controls on the free rows nearest the target', () => {
  const app = buildApp(6);
  strictEqual(app.placeGateFromCell({ column: 0, row: 4 }, entryOf(app, 'Toffoli')).conflict, false);
  const rows = gateAt(app).controls.map((c) => c.row).sort();
  deepStrictEqual(rows, [3, 5]);
});

test('placeGateAt (arity path) also assigns nearest free rows for controls and target2', () => {
  const app = buildApp(6);
  strictEqual(app.placeGateAt(0, 3, 'CNOT').conflict, false);
  deepStrictEqual(gateAt(app).controls, [{ row: 2, on: true }]);
  strictEqual(app.placeGateAt(1, 3, 'SWAP').conflict, false);
  strictEqual(gateAt(app, 1).target2, 2);
});

test('cycleControl adds a control, flips it to anti, then removes it', () => {
  const app = buildApp();
  app.placeGateAt(0, 2, 'X');
  strictEqual(app.cycleControl(0, 2, 0).conflict, false);
  deepStrictEqual(gateAt(app).controls, [{ row: 0, on: true }]);
  app.cycleControl(0, 2, 0);
  deepStrictEqual(gateAt(app).controls, [{ row: 0, on: false }]);
  app.cycleControl(0, 2, 0);
  deepStrictEqual(gateAt(app).controls, []);
});

test('cycleControl refuses rows used by another gate and subcircuit boxes', () => {
  const app = buildApp();
  app.placeGateAt(0, 2, 'X');
  app.placeGateAt(0, 4, 'H');
  const result = app.cycleControl(0, 2, 4);
  strictEqual(result.conflict, true);
  strictEqual(gateAt(app).controls.length, 0);
  strictEqual(app.cycleControl(0, 0, 1).conflict, true);
});

test('moveControl moves a control to a free row of the same column and keeps anti state', () => {
  const app = buildApp();
  app.placeGateAt(0, 2, 'X');
  app.cycleControl(0, 2, 0);
  app.cycleControl(0, 2, 0);
  strictEqual(app.moveControl(0, 2, 0, 4).conflict, false);
  deepStrictEqual(gateAt(app).controls, [{ row: 4, on: false }]);
  strictEqual(app.moveControl(0, 2, 4, 2).conflict, true);
  strictEqual(app.moveControl(0, 2, 4, 9).conflict, true);
  strictEqual(app.moveControl(0, 2, 1, 3).conflict, true);
  strictEqual(app.moveControl(0, 2, 4, 4).noop, true);
});

test('fixed-control-count gates refuse add/remove controls but allow flip and move', () => {
  for (const name of ['CNOT', 'CZ', 'Toffoli', 'Cu1', 'SWAP']) {
    const app = buildApp(6);
    app.placeGateAt(0, 3, name);
    const before = gateAt(app).controls.map((c) => ({ ...c }));
    const free = [0, 1, 2, 3, 4, 5].find((r) => r !== 3 && !before.some((c) => c.row === r) && r !== gateAt(app).target2);
    const added = app.cycleControl(0, 3, free);
    strictEqual(added.conflict, true, `${name} add`);
    strictEqual(added.reason, 'fixed-control-count');
    ok(/needs exactly/.test(app._statusEl.textContent), `${name} status`);
    deepStrictEqual(gateAt(app).controls, before, `${name} unchanged`);
    if (before.length === 0) continue;
    strictEqual(app.removeControlAt(0, 3, before[0].row).conflict, true, `${name} remove`);
    strictEqual(app.setControlPolarity(0, 3, before[0].row, false).conflict, false, `${name} flip`);
    strictEqual(app.moveControl(0, 3, before[0].row, free).conflict, false, `${name} move`);
    strictEqual(gateAt(app).controls.length, before.length);
    // Every circuit the editor can reach still steps through the simulator.
    app.seekAfterColumn(0);
  }
});

test('conflict cells reach the render payload and clear again', () => {
  const app = buildApp();
  const payloads = [];
  app.onRender((p) => payloads.push(p));
  app.setConflictCells([{ column: 1, row: 2 }]);
  app.notify();
  deepStrictEqual(payloads.at(-1).conflictCells, [{ column: 1, row: 2 }]);
  app.setConflictCells([]);
  app.notify();
  deepStrictEqual(payloads.at(-1).conflictCells, []);
});

test('arm sticky flag is cleared when the armed entry is cleared', () => {
  const app = buildApp();
  app.setArmSticky(true);
  ok(app.isArmSticky());
  app.clearArmedEntry();
  strictEqual(app.isArmSticky(), false);
});
