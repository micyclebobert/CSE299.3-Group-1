import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Inspector } from '../../../src/inspector/Inspector.js';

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

function buildApp(withInspector = true) {
  const statusEl = makeElement();
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    ...(withInspector ? { Inspector } : {}),
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl,
  });
  return { app, statusEl };
}

// H on q0 in column 0, empty column 1, X on q1 in column 2.
function gappedCircuit(app) {
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  app.addColumn();
  app.placeGateAt(2, 1, 'X');
}

test('playhead boundary: 0 at start, after the last executed column, all columns at the end', () => {
  const { app } = buildApp();
  gappedCircuit(app);
  const columns = app.currentCircuit.columns.length;
  app._stepTrace.seek(0);
  strictEqual(app.getPlayheadBoundary(), 0);
  app._stepTrace.seek(1);
  strictEqual(app.getPlayheadBoundary(), 1, 'after column 1; the empty column 2 is not a step');
  app._stepTrace.seek(app.getTotalSteps());
  strictEqual(app.getPlayheadBoundary(), columns, 'final step sits after the last column');
});

test('playhead stays before a subcircuit column until all its steps have run', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeSubcircuitAt(0, 0, app.catalog.find((e) => e.name === 'Bell'));
  app.placeGateAt(1, 2, 'X');
  const total = app.getTotalSteps();
  ok(total >= 3);
  app._stepTrace.seek(1);
  strictEqual(app.getPlayheadBoundary(), 0, 'inside the box');
  app._stepTrace.seek(2);
  strictEqual(app.getPlayheadBoundary(), 1);
  app._stepTrace.seek(total);
  strictEqual(app.getPlayheadBoundary(), 2);
});

test('seekAfterColumn runs every step up to and including that column', () => {
  const { app } = buildApp();
  gappedCircuit(app);
  strictEqual(app.seekAfterColumn(0), true);
  strictEqual(app.getPlayheadBoundary(), 1);
  strictEqual(app.getCurrentStep(), app.stepAfterColumn(0));
  app.seekAfterColumn(1);
  strictEqual(app.getPlayheadBoundary(), 2, 'empty column 2: same state, playhead honours the clicked column');
  strictEqual(app.getCurrentStep(), 1);
  app.seekAfterColumn(2);
  strictEqual(app.getCurrentStep(), app.getTotalSteps());
  app.seekAfterColumn(0);
  strictEqual(app.getCurrentStep(), 1, 'seeking backwards works too');
  strictEqual(app.seekAfterColumn(-1), false);
});

test('draw payload carries the playhead boundary and ruler hover', () => {
  const { app } = buildApp();
  gappedCircuit(app);
  let payload = null;
  app.onRender((p) => { payload = p; });
  app.setRulerHover(2);
  app.seekAfterColumn(0);
  strictEqual(payload.playheadBoundary, 1);
  strictEqual(payload.rulerHover, 2);
  app.setRulerHover(null);
  strictEqual(app.getRulerHover(), null);
});

test('ribbon cycles off -> probabilities -> bloch -> off and reports the mode', () => {
  const { app, statusEl } = buildApp();
  strictEqual(app.getRibbonMode(), 'off');
  deepStrictEqual([app.cycleRibbonMode(), app.cycleRibbonMode(), app.cycleRibbonMode()], ['probabilities', 'bloch', 'off']);
  strictEqual(app.setRibbonMode('nonsense'), false);
  ok(statusEl.textContent.includes('off'));
});

test('ribbon cells hold the state after each column and follow edits', () => {
  const { app } = buildApp();
  gappedCircuit(app);
  strictEqual(app.getRibbon(), null, 'off draws nothing');
  app.setRibbonMode('probabilities');
  const ribbon = app.getRibbon();
  strictEqual(ribbon.mode, 'probabilities');
  strictEqual(ribbon.cells.length, 3);
  ok(Math.abs(ribbon.cells[0].p1[0] - 0.5) < 1e-9, 'after the H column');
  ok(Math.abs(ribbon.cells[1].p1[0] - 0.5) < 1e-9, 'empty column repeats the previous state');
  ok(Math.abs(ribbon.cells[2].p1[1] - 1) < 1e-9, 'after the X column');
  app.placeGateAt(1, 0, 'X');
  strictEqual(app.getRibbon().cells.length, 3);
  ok(Math.abs(app.getRibbon().cells[1].p1[0] - 0.5) < 1e-9, 'X|+> is still |+>: recomputed for the new trace');
});

test('ribbon is hidden with a message when per-step data is unavailable', () => {
  const noInspector = buildApp(false);
  noInspector.app.placeGateAt(0, 0, 'H');
  noInspector.app.setRibbonMode('bloch');
  strictEqual(noInspector.app.ribbonAvailable(), false);
  strictEqual(noInspector.app.getRibbon(), null);
  noInspector.app.setRibbonMode('off');
  noInspector.app.cycleRibbonMode();
  ok(noInspector.statusEl.textContent.includes('per-step'));

  const large = buildApp();
  large.app.resetCircuit(14);
  large.app.setRibbonMode('probabilities');
  strictEqual(large.app.getRibbon(), null, 'above the dense limit the ribbon needs the heavy readouts');
});

test('playhead label, ruler highlight and step text agree with an empty column and a box', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeSubcircuitAt(0, 0, app.catalog.find((e) => e.name === 'Bell'));
  app.addColumn();
  app.addColumn();
  app.placeGateAt(3, 2, 'X');
  const total = app.getTotalSteps();
  for (let step = 0; step <= total; step += 1) {
    app._stepTrace.seek(step);
    const boundary = app.getStepBoundary();
    strictEqual(app.getPlayheadBoundary(), boundary.column);
    strictEqual(app.getCurrentVirtualColumn(), boundary.column - 1, `ruler highlight at step ${step}`);
    ok(app.describeStep().endsWith(`(step ${step}/${total})`));
    ok(app.getPlayheadLabel().length > 0);
    strictEqual(app.getTransportInfo().label, app.describeStep());
    strictEqual(app.playheadPayload().playheadLabel, app.getPlayheadLabel());
  }
  app._stepTrace.seek(1);
  ok(app.describeStep().startsWith('inside column 1'), app.describeStep());
  ok(app.getPlayheadLabel().startsWith('in col 1'));
});

test('clicking an empty column labels the clicked column until the step changes', () => {
  const { app } = buildApp();
  gappedCircuit(app); // columns: 0 H, 1 empty, 2 X
  app.seekAfterColumn(0);
  strictEqual(app.getPlayheadLabel(), 'after col 1');
  app.seekAfterColumn(1);
  strictEqual(app.getCurrentStep(), 1, 'same state as after column 0');
  strictEqual(app.getPlayheadLabel(), 'after col 2');
  ok(app.describeStep().startsWith('after column 2 '), app.describeStep());
  strictEqual(app.getPlayheadBoundary(), 2);
  strictEqual(app.getCurrentVirtualColumn(), 1);
  strictEqual(app.playheadPayload().playheadLabel, 'after col 2');
  strictEqual(app.describeStep(1, { short: true }), 'after col 2');
  app._stepTrace.seek(2);
  strictEqual(app.getPlayheadLabel(), 'after col 3');
  app._stepTrace.seek(1);
  strictEqual(app.getPlayheadLabel(), 'after col 1', 'preference does not resurface');
  app.seekAfterColumn(1);
  app.seek(2);
  app.seek(1);
  strictEqual(app.getPlayheadLabel(), 'after col 1');
});
