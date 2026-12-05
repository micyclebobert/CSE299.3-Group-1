// Span-aware placement, selection, control and paste cases for the AppController (split from AppControllerPlacement.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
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

function buildApp() {
  const statusEl = makeElement();
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl,
  });
  return { app, statusEl };
}
const bell = (app, expanded = false) => ({ ...app.catalog.find((e) => e.name === 'Bell'), expanded });

function withExpandedBell() {
  const { app, statusEl } = buildApp();
  app.resetCircuit(4);
  strictEqual(app.placeSubcircuitAt(0, 0, bell(app, true)).conflict, false);
  return { app, statusEl };
}

test('an expanded box leaves other rows free beside its inner steps but blocks its own', () => {
  const { app } = withExpandedBell();
  strictEqual(app.currentCircuit.columns[0].gates[0].expanded, true);
  strictEqual(app.placeGateAt(1, 0, 'X').conflict, true);
  strictEqual(app.placeGateAt(1, 1, 'X').conflict, true);
  strictEqual(app.previewPlacementConflict(app.findEntry('X'), 1, 1), true);
  strictEqual(app.previewPlacementConflict(app.findEntry('X'), 1, 2), false);
  strictEqual(app.placeGateAt(1, 2, 'X').conflict, false);
});

test('a conflict while placing next to a collapsed box is reported with a reason, never thrown', () => {
  const { app, statusEl } = buildApp();
  app.resetCircuit(4);
  app.placeSubcircuitAt(0, 0, bell(app));
  const r = app.placeGateAt(0, 3, 'X');
  strictEqual(r.conflict, true);
  ok(/reserved by collapsed/.test(r.reason));
});

test('selecting a span cell stores the anchor column; delete through a span cell removes the box', () => {
  const { app } = withExpandedBell();
  const sel = app.selectGate(1, 1);
  strictEqual(sel.conflict, false);
  strictEqual(sel.column, 0);
  strictEqual(app.getSelectedCell().column, 0);
  strictEqual(app.getSelectedGateEntry().subcircuitName, 'Bell');
  strictEqual(app.deleteGate(1, 1).conflict, false);
  ok(app.currentCircuit.columns.every((c) => c.gates.length === 0));
});

test('moveGate of an expanded box keeps the flag and moves the selection to the new anchor', () => {
  const { app } = withExpandedBell();
  strictEqual(app.moveGate(1, 0, 3, 0).conflict, false);
  const moved = app.currentCircuit.columns[2].gates[0];
  strictEqual(moved.expanded, true);
  strictEqual(app.getSelectedCell().column, 2);
});

test('control cycling and moving refuse a row blocked by a span', () => {
  const { app } = withExpandedBell();
  app.placeGateAt(1, 3, 'X');
  const before = app.currentCircuit;
  strictEqual(app.cycleControl(1, 3, 0).conflict, true);
  strictEqual(app.currentCircuit, before);
  strictEqual(app.cycleControl(1, 3, 2).conflict, false);
  strictEqual(app.moveControl(1, 3, 2, 1).conflict, true, 'row 1 is covered by the box');
  strictEqual(app.currentCircuit.columns[1].gates[0].controls[0].row, 2);
});

test('pasting where a span blocks the rows is reported as a conflict, not thrown', () => {
  const { app } = withExpandedBell();
  app.placeGateAt(1, 3, 'X');
  app.selectCellAt(1, 3);
  strictEqual(app.copySelection().conflict, false);
  const before = app.currentCircuit;
  const r = app._pasteInto(1, 0, {});
  strictEqual(r.conflict, true);
  strictEqual(app.currentCircuit, before);
});

test('duplicating an expanded box keeps the flag or reports a conflict', () => {
  const { app } = withExpandedBell();
  app.selectCellAt(1, 0);
  const r = app.duplicateSelection();
  if (r.conflict) strictEqual(typeof r.reason, 'string');
  else ok(app.currentCircuit.columns.flatMap((c) => c.gates).filter((g) => g.subcircuit).every((g) => g.expanded));
});
