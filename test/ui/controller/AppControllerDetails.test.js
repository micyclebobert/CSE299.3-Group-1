// Gesture undo folding, control polarity/add/remove and hasInspector for AppController.
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { makeEl } from '../../helpers/fakeDom.js';

import '../../../src/_main.js';

globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: makeEl };

class MockInspector { constructor(stepTrace) { this._stepTrace = stepTrace; } }

function buildApp(withInspector = true) {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    ...(withInspector ? { Inspector: MockInspector } : {}),
    canvasEl: makeEl('canvas'), paletteEl: makeEl('div'), inspectorEl: makeEl('div'), codeEl: makeEl('textarea'), statusEl: makeEl('div'),
  });
  app.resetCircuit(4);
  return app;
}
const place = (app, name, column, row) => app.placeGateFromCell({ column, row }, app.catalog.find((e) => e.name === name));
const gateAt = (app, column) => app.currentCircuit.columns[column].gates[0];

test('hasInspector reflects the injected leaf', () => {
  strictEqual(buildApp(true).hasInspector(), true);
  strictEqual(buildApp(false).hasInspector(), false);
});

test('a gesture applies edits live but leaves one undo entry', () => {
  const app = buildApp();
  place(app, 'Rx', 0, 0);
  const base = gateAt(app, 0).thetaRad;
  app.beginGesture();
  strictEqual(app.isGestureActive(), true);
  for (const t of [0.1, 0.2, 0.3]) app.setGateParameter(0, 0, t);
  strictEqual(gateAt(app, 0).thetaRad, 0.3);
  app.endGesture();
  strictEqual(app.isGestureActive(), false);
  app.undo();
  strictEqual(gateAt(app, 0).thetaRad, base, 'one undo restores the pre-drag angle');
  app.redo();
  strictEqual(gateAt(app, 0).thetaRad, 0.3);
});

test('endGesture without a gesture or with no net change adds nothing', () => {
  const app = buildApp();
  place(app, 'Rx', 0, 0);
  app.endGesture();
  app.beginGesture();
  app.endGesture();
  app.undo();
  ok(app.currentCircuit.columns.every((c) => c.gates.length === 0), 'the single undo removes the placement, so the empty gesture added no entry');
});

test('control add, polarity and remove; conflicts are reported', () => {
  const app = buildApp();
  place(app, 'X', 0, 1);
  strictEqual(app.addControlAt(0, 1, 0, true).conflict, false);
  deepStrictEqual(gateAt(app, 0).controls, [{ row: 0, on: true }]);
  strictEqual(app.setControlPolarity(0, 1, 0, false).conflict, false);
  strictEqual(gateAt(app, 0).controls[0].on, false);
  strictEqual(app.addControlAt(0, 1, 3, false).conflict, false);
  ok(gateAt(app, 0).controls.some((c) => c.row === 3 && c.on === false));
  strictEqual(app.addControlAt(0, 1, 1, true).conflict, true, 'target row is not free');
  strictEqual(app.setControlPolarity(0, 1, 2, true).conflict, true, 'no control on row 2');
  strictEqual(app.removeControlAt(0, 1, 2).conflict, true);
  strictEqual(app.removeControlAt(0, 1, 0).conflict, false);
  strictEqual(gateAt(app, 0).controls.length, 1);
});
