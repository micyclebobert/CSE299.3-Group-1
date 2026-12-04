import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { DetailsPanel } from '../../../src/ui/details/DetailsPanel.js';
import { Selection } from '../../../src/editor/Selection.js';
import { createShell, Inspector, Debugger, DebuggerUI, gateInfo } from '../../../src/_main.js';
import { makeEl, fakeDoc, textOf, byClass } from '../../helpers/fakeDom.js';

globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: (t) => Object.assign(makeEl(t), { getContext: () => ({}) }) };

function build({ withInspector = true } = {}) {
  const { history, interaction, catalog, cache } = createShell();
  const app = new AppController({
    history, interaction, catalog, theme: null, cache, gateInfo,
    ...(withInspector ? { Inspector } : {}), Debugger, DebuggerUI,
    canvasEl: makeEl('canvas'), paletteEl: makeEl('div'), inspectorEl: makeEl('div'), codeEl: makeEl('textarea'), statusEl: makeEl('div'),
  });
  app.resetCircuit(3);
  const place = (name, column, row) => app.placeGateFromCell({ column, row }, app.catalog.find((e) => e.name === name));
  place('H', 0, 0);
  place('CNOT', 1, 1);
  const root = makeEl('div');
  const panel = DetailsPanel(root, app, { doc: fakeDoc(), timers: { set: (fn) => { fn(); return 1; }, clear() {} } });
  return { app, root, panel, place };
}

test('nothing selected shows the circuit summary with outcomes', () => {
  const { root, app } = build();
  app.clearSelection();
  const text = textOf(root);
  ok(text.includes('Circuit summary') && text.includes('3 qubits') && text.includes('Most likely outcomes'));
});

test('selecting a gate shows its card; selecting a column shows the state diff; a row shows odds', () => {
  const { root, app } = build();
  app.selectGate(0, 0);
  ok(textOf(root).includes('Hadamard'));
  app.selectColumn(0);
  const col = textOf(root);
  ok(col.includes('Column 1') && col.includes('State before') && col.includes('Hadamard on row 0'));
  app.selectRow(0);
  ok(textOf(root).includes('Measurement odds'));
  app.setSelection(Selection.ofColumns(0, 1));
  ok(textOf(root).includes('2 items selected'));
});

test('without an inspector the row card and outcomes hide gracefully', () => {
  const { root, app } = build({ withInspector: false });
  app.clearSelection();
  ok(!textOf(root).includes('Most likely'));
  app.selectRow(1);
  ok(textOf(root).includes('not available'));
});

test('the debugger step re-renders step-dependent cards', () => {
  const { root, app } = build();
  app.clearSelection();
  app.seek(0);
  ok(textOf(root).includes('start (step 0/'));
  app.seek(1);
  ok(textOf(root).includes('(step 1/'));
});

test('editing from the card changes the circuit; a theta drag is one undo step', () => {
  const { root, app, place } = build();
  place('Rx', 2, 2);
  app.selectGate(2, 2);
  const slider = byClass(root, 'details-slider')[0];
  ok(slider, 'rotation gate has a slider');
  const undoDepthBefore = [];
  for (const v of ['0.5', '1', '1.5']) { slider.value = v; slider.fire('input'); }
  strictEqual(app.currentCircuit.columns[2].gates[0].thetaRad, 1.5, 'live preview applied');
  slider.fire('change');
  app.undo();
  ok(app.currentCircuit.columns[2].gates[0].thetaRad !== 1.5 && app.currentCircuit.columns[2].gates[0].thetaRad !== 1, 'one undo reverts the whole drag');
  strictEqual(app.currentCircuit.columns[2].gates.length, 1, 'gate itself survives the undo');
  void undoDepthBefore;
});

test('control polarity toggle works; a plain gate can drop its control, CNOT cannot', () => {
  const { root, app, place } = build();
  app.selectGate(1, 1);
  strictEqual(byClass(root, 'details-remove').length, 0, 'CNOT keeps its control');
  byClass(root, 'details-toggle')[0].fire('click');
  strictEqual(app.currentCircuit.columns[1].gates[0].controls[0].on, false);
  place('X', 2, 2);
  app.selectGate(2, 2);
  byClass(root, 'details-add')[0].fire('click');
  strictEqual(app.currentCircuit.columns[2].gates[0].controls.length, 1);
  byClass(root, 'details-remove')[0].fire('click');
  strictEqual(app.currentCircuit.columns[2].gates[0].controls.length, 0);
});

test('focus moves into the card or falls back to the panel', () => {
  const { panel, app, root } = build();
  app.selectGate(0, 0);
  strictEqual(panel.focus(), true);
  app.clearSelection();
  root.children = [];
  strictEqual(panel.focus(), false);
  strictEqual(root.focused, true);
});

test('a picked basis state shows its card until it is cleared', () => {
  const { root, app } = build();
  app.clearSelection();
  app.setHighlightBasis(5);
  const text = textOf(root);
  ok(text.includes('Basis state') && text.includes('|101⟩') && text.includes('q2=1'));
  app.setHighlightBasis(null);
  ok(textOf(root).includes('Circuit summary'));
});

function rowAnimApp(reducedMotion = false) {
  const { history, interaction, catalog, cache } = createShell();
  const app = new AppController({
    history, interaction, catalog, theme: null, cache, gateInfo, Inspector, Debugger, DebuggerUI,
    canvasEl: makeEl('canvas'), paletteEl: makeEl('div'), inspectorEl: makeEl('div'), codeEl: makeEl('textarea'), statusEl: makeEl('div'),
  });
  app.resetCircuit(2);
  app.placeGateFromCell({ column: 0, row: 0 }, app.catalog.find((e) => e.name === 'X'));
  const q = [];
  const clock = { t: 0 };
  const root = makeEl('div');
  const doc = { createElement: (t) => Object.assign(makeEl(t), { getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
  DetailsPanel(root, app, { doc, raf: (fn) => { q.push(fn); }, now: () => clock.t, reducedMotion, timers: { set: (fn) => { fn(); return 1; }, clear() {} } });
  return { app, q };
}

test('a row card re-rendered at a new step of the same circuit animates', () => {
  const { app, q } = rowAnimApp();
  app.seek(0);
  app.selectRow(0);
  strictEqual(q.length, 0, 'first render of the row is static');
  app.seek(1);
  ok(q.length > 0, 'animation scheduled when the step changes');
});

test('no row-card animation when the circuit changes or motion is reduced', () => {
  const a = rowAnimApp();
  a.app.seek(0);
  a.app.selectRow(0);
  a.app.placeGateFromCell({ column: 1, row: 1 }, a.app.catalog.find((e) => e.name === 'X'));
  a.app.seek(1);
  strictEqual(a.q.length, 0);
  const r = rowAnimApp(true);
  r.app.seek(0);
  r.app.selectRow(0);
  r.app.seek(1);
  strictEqual(r.q.length, 0);
});
