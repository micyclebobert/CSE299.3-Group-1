import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { Selection } from '../../../src/editor/Selection.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs during simulation.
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

function buildApp(rows = 4) {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: class { constructor(t) { this._t = t; } },
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  app.newCircuit(rows);
  return app;
}
const names = (app) => app.currentCircuit.columns.map((c) => c.gates.map((g) => `${g.name}@${g.target}`).join(','));

function seed(app) {
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(0, 2, 'X');
  app.placeGateAt(1, 1, 'Z');
}

test('single gate selection stays the classic one-cell selection', () => {
  const app = buildApp();
  seed(app);
  app.selectGate(0, 2);
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 2 });
  ok(app.getSelection().isSingleCell());
  app.setSelection(Selection.ofRect(0, 0, 1, 2));
  strictEqual(app.getSelectedCell(), null);
  strictEqual(app.getSelection().cells.length, 6);
  app.setSelection(Selection.ofCell(1, 1));
  deepStrictEqual(app.getSelectedCell(), { column: 1, row: 1 }, 'a lone gate cell becomes the gate selection');
  app.setSelection(Selection.ofCell(3, 3));
  strictEqual(app.getSelectedCell(), null);
  ok(app.getSelection().contains(3, 3));
  app.clearSelection();
  ok(app.getSelection().isEmpty());
});

test('row, column, extend and select-all helpers build the expected selections', () => {
  const app = buildApp();
  seed(app);
  app.selectRow(1);
  app.selectRow(3, { extend: true });
  deepStrictEqual(app.getSelection().rows, [1, 2, 3]);
  app.selectColumn(1);
  deepStrictEqual(app.selectionColumnSpan(), { column0: 1, column1: 1 });
  app.selectColumn(0, { extend: true });
  deepStrictEqual(app.getSelection().columns, [0, 1]);
  app.selectCellAt(0, 0);
  app.extendSelectionTo(1, 1);
  strictEqual(app.getSelection().cells.length, 4);
  app.selectAll();
  ok(app.selectionHasGates());
  ok(app.getSelection().contains(1, 3));
  ok(app.hasGateAt(0, 0));
  ok(!app.hasGateAt(1, 0));
});

test('copy / paste merges into a free column and inserts when rows clash', () => {
  const app = buildApp();
  seed(app);
  app.selectGate(0, 0);
  strictEqual(app.copySelection().conflict, false);
  ok(app.hasClipboard());
  app.selectCellAt(1, 3);
  strictEqual(app.pasteClipboard().conflict, false);
  deepStrictEqual(names(app), ['H@0,X@2', 'Z@1,H@3']);
  app.selectCellAt(0, 0);
  app.pasteClipboard();
  strictEqual(app.currentCircuit.columns.length, 3, 'row 0 is taken in column 0, so a column is inserted');
});

test('paste pulls a tall clip up instead of overflowing and reports an empty clipboard', () => {
  const app = buildApp();
  seed(app);
  strictEqual(app.pasteClipboard().conflict, true);
  app.setSelection(Selection.ofRect(0, 0, 0, 2));
  app.copySelection();
  app.selectCellAt(3, 3);
  strictEqual(app.pasteClipboard().conflict, false);
  deepStrictEqual(app.getSelection().bounds(app.selectionDims()), { column0: 3, column1: 3, row0: 1, row1: 3 });
});

test('cut, delete and duplicate act on the selection', () => {
  const app = buildApp();
  seed(app);
  app.setSelection(Selection.ofColumns(0));
  strictEqual(app.duplicateSelection().conflict, false);
  deepStrictEqual(names(app), ['H@0,X@2', 'H@0,X@2', 'Z@1']);
  app.setSelection(Selection.ofRows(2));
  strictEqual(app.cutSelection().conflict, false);
  deepStrictEqual(names(app), ['H@0', 'H@0', 'Z@1']);
  ok(app.hasClipboard());
  app.selectCellAt(3, 3);
  strictEqual(app.deleteSelection().conflict, true);
  app.setSelection(Selection.ofColumns(0, 1));
  strictEqual(app.deleteSelection().conflict, false);
  deepStrictEqual(names(app), ['', '', 'Z@1']);
  strictEqual(app.copySelection().conflict, true);
  strictEqual(app.duplicateSelection().conflict, true);
});

test('groupSelection replaces a rectangle with a named box and refuses bad groups', () => {
  const app = buildApp();
  app.placeGateAt(0, 1, 'H');
  app.placeGateAt(1, 2, 'CNOT');
  const before = app.currentCircuit;
  app.setSelection(Selection.ofRect(0, 0, 1, 1));
  strictEqual(app.groupSelection('Pair').conflict, true, 'CNOT reaches outside the rows');
  strictEqual(app.currentCircuit, before);
  app.setSelection(Selection.ofRect(0, 1, 1, 3));
  strictEqual(app.groupSelection('  Pair  ').conflict, false);
  ok(app.currentCircuit.subcircuits.Pair);
  ok(app.currentCircuit.columns[0].gates.some((g) => g.subcircuit === 'Pair'));
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 1 }, 'the new box becomes the selected gate');
  app.clearSelection();
  strictEqual(app.groupSelection('Q').conflict, true);
});

test('positional row and column edits', () => {
  const app = buildApp(3);
  seed(app);
  strictEqual(app.insertQubitRowAt(1).conflict, false);
  strictEqual(app.numQubits, 4);
  deepStrictEqual(names(app), ['H@0,X@3', 'Z@2']);
  deepStrictEqual(app.getSelection().rows, [1]);
  strictEqual(app.removeQubitRowAt(0).conflict, true, 'row 0 holds H');
  strictEqual(app.removeQubitRowAt(1).conflict, false);
  deepStrictEqual(names(app), ['H@0,X@2', 'Z@1']);
  strictEqual(app.insertColumnAtIndex(1).conflict, false);
  deepStrictEqual(names(app), ['H@0,X@2', '', 'Z@1']);
  strictEqual(app.insertColumnAtIndex(9).conflict, true);
  strictEqual(app.insertQubitRowAt(99).conflict, true);
});

test('replacementCandidates lists same-arity gates and replaceGateWith swaps one', () => {
  const app = buildApp();
  seed(app);
  const list = app.replacementCandidates(0, 0).map((e) => e.name);
  ok(list.includes('X') && list.includes('Z') && !list.includes('H') && !list.includes('CNOT'));
  strictEqual(app.replacementCandidates(3, 3).length, 0);
  strictEqual(app.replaceGateWith(0, 0, 'Y').conflict, false);
  deepStrictEqual(names(app), ['X@2,Y@0', 'Z@1']);
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 0 });
  strictEqual(app.replaceGateWith(0, 0, 'Nope').conflict, true);
});

test('render payload carries the selection and rubber band', () => {
  const app = buildApp();
  seed(app);
  let payload = null;
  app.onRender((p) => { payload = p; });
  app.setRubberBand({ x0: 1, y0: 2, x1: 3, y1: 4 });
  deepStrictEqual(payload.rubberBand, { x0: 1, y0: 2, x1: 3, y1: 4 });
  app.selectRow(0);
  app.notify();
  deepStrictEqual(payload.selection.rows, [0]);
  app.setRubberBand(null);
  strictEqual(payload.rubberBand, null);
});

test('setHighlights puts rows/columns in the draw payload and null clears them', () => {
  const app = buildApp();
  const payloads = [];
  app.onRender((p) => payloads.push(p));
  app.setHighlights({ rows: [1], columns: [0, 2] });
  deepStrictEqual(payloads.at(-1).highlights, { rows: [1], columns: [0, 2] });
  app.setHighlights({ rows: [], columns: [] });
  strictEqual(payloads.at(-1).highlights, null);
  app.setHighlights({ rows: [0], columns: [] });
  app.setHighlights(null);
  strictEqual(payloads.at(-1).highlights, null);
});

test('replaceGateWith keeps the wiring of a multi-row gate', () => {
  const app = buildApp();
  app.resetCircuit(3);
  const gate = new Gate({ name: 'CNOT', target: 2, controls: [{ row: 0, on: false }] });
  app._setCircuit(new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [gate] })] }));
  strictEqual(app.replaceGateWith(0, 2, 'CZ').conflict, false);
  const next = app.currentCircuit.columns[0].gates[0];
  strictEqual(next.name, 'CZ');
  strictEqual(next.target, 2);
  deepStrictEqual(next.controls, [{ row: 0, on: false }]);
});

test('undo and replace clamp selection, highlights, hover, anchor and cursor to the new circuit', () => {
  const app = buildApp(4);
  seed(app);
  app.setSelection(Selection.ofRect(0, 0, 1, 3), { anchor: { column: 1, row: 3 } });
  app.setHighlights({ rows: [1, 3], columns: [0, 1] });
  app.setHoverCell({ column: 1, row: 3 });
  app.setCursor({ column: 2, row: 3 });
  app.newCircuit(2);
  strictEqual(app.getSelection().isEmpty(), true, 'a document replacement clears the selection');
  strictEqual(app.getHoverCell(), null);
  strictEqual(app.getCursor(), null);
  strictEqual(app.selectionPayload().highlights, null);
  // Undo past an edit that removed content: out-of-range cells and rows are dropped, in-range ones stay.
  const small = buildApp(4);
  small.placeGateAt(0, 0, 'H');
  small.setSelection(Selection.ofRect(0, 0, 1, 3));
  small.setHighlights({ rows: [3], columns: [1] });
  small.setHoverCell({ column: 1, row: 3 });
  small.removeQubitRow(3);
  for (const cell of small.getSelection().cells) ok(cell.row < 3 && cell.column < small.currentCircuit.columns.length, `${cell.column},${cell.row}`);
  strictEqual(small.getHoverCell(), null);
  strictEqual(small.selectionPayload().highlights, null);
});

test('the keyboard cursor can sit on empty cells and one column past the last; placing there appends a column', () => {
  const app = buildApp(3);
  app.placeGateAt(0, 0, 'H');
  app.setCursor({ column: 5, row: 9 });
  deepStrictEqual(app.getCursor(), { column: 1, row: 2 }, 'clamped to one past the last column and the last row');
  strictEqual(app.getSelectedCell(), null, 'an empty cell selects no gate');
  app.setSelectedEntry(app.findEntry('X'));
  strictEqual(app.selectionPayload().cursorGhost, 'X');
  const result = app.placeGateFromCell(app.getCursor(), app.findEntry('X'));
  strictEqual(result.conflict, false);
  strictEqual(app.currentCircuit.columns.length, 2);
  app.setCursor({ column: 0, row: 0 });
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 0 }, 'a gate under the cursor is selected');
});

test('clipboard JSON round trip: copy writes a canonical circuit, foreign JSON becomes pasteable at the cursor', () => {
  const app = buildApp(4);
  app.placeGateAt(0, 1, 'H');
  app.placeGateAt(1, 2, 'X');
  strictEqual(app.clipboardJson(), null);
  app.setSelection(Selection.ofRect(0, 1, 1, 2));
  app.copySelection();
  const json = app.clipboardJson();
  const parsed = JSON.parse(json);
  strictEqual(parsed.format, 'simqc-circuit');
  strictEqual(parsed.numQubits, 2);
  strictEqual(app.pastePreview().columns, 2, 'a copy waits for a paste with a footprint preview');
  const other = buildApp(4);
  strictEqual(other.setClipboardFromJson('not json').conflict, true);
  strictEqual(other.setClipboardFromJson(JSON.stringify({ ...parsed, columns: [] })).conflict, true);
  strictEqual(other.setClipboardFromJson(json).conflict, false);
  other.placeGateAt(2, 0, 'Z');
  other.setCursor({ column: 3, row: 2 });
  deepStrictEqual(other.pastePreview(), { column: 3, row: 2, columns: 2, rows: 2 });
  other.pasteClipboard();
  strictEqual(other.currentCircuit.columns.length, 5);
  strictEqual(other.currentCircuit.columns[3].gates[0].name, 'H');
  strictEqual(other.currentCircuit.columns[3].gates[0].target, 2);
  strictEqual(other.pastePreview(), null, 'pasting dismisses the preview');
});

test('duplicateSelection leaves the clipboard holding the copied gate', () => {
  const app = buildApp();
  seed(app);
  app.setSelection(Selection.ofCell(0, 0));
  app.copySelection();
  const copied = app.clipboardJson();
  app.setSelection(Selection.ofCell(1, 1));
  strictEqual(app.duplicateSelection().conflict, false);
  strictEqual(app.clipboardJson(), copied);
});
