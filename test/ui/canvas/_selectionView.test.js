import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { initSelectionView } from '../../../src/ui/canvas/_selectionView.js';
import { Selection } from '../../../src/editor/Selection.js';
import { gridGeometry as g } from '../../../src/editor/gridGeometry.js';

function setup({ gateAt = () => false } = {}) {
  const log = [];
  const state = { selection: Selection.empty(), hasGates: false };
  const app = {
    currentCircuit: { numQubits: 3, columns: [1, 2, 3] }, numQubits: 3, viewScale: 1,
    getSelection: () => state.selection,
    getSelectedCell: () => (state.selection.isSingleCell() ? state.selection.cells[0] : null),
    selectionHasGates: () => state.hasGates,
    hasGateAt: gateAt,
    setSelection(s) { state.selection = s; log.push(['set']); },
    selectRow(row, o) { state.selection = Selection.ofRows(row); log.push(['row', row, Boolean(o?.extend)]); },
    selectColumn(c, o) { state.selection = Selection.ofColumns(c); log.push(['col', c, Boolean(o?.extend)]); },
    selectCellAt(c, r) { state.selection = Selection.ofCell(c, r); log.push(['cell', c, r]); },
    selectGate(c, r) { state.selection = Selection.ofCell(c, r); state.hasGates = true; log.push(['gate', c, r]); return { conflict: false }; },
    extendSelectionTo: (c, r) => log.push(['extend', c, r]),
    clearSelection() { state.selection = Selection.empty(); log.push(['clear']); },
    setRubberBand: (r) => log.push(['band', r]),
  };
  const listeners = {};
  const canvas = { addEventListener(t, h) { listeners[t] = h; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 10, top: 20 }) };
  const menus = [];
  const view = initSelectionView(app, canvas, { toWorld: (x, y) => ({ x, y }), openMenu: (k, x, y) => menus.push([k, x, y]) });
  return { view, log, state, menus, listeners };
}
const at = (c, r) => g.cellCenter(c, r);
const labelAt = (r) => ({ x: 10, y: g.cellCenter(0, r).y });

test('row label click selects the row, shift extends', () => {
  const { view, log } = setup();
  strictEqual(view.pointerDown({}, labelAt(1), { armed: false }), true);
  view.pointerDown({ shiftKey: true }, labelAt(2), { armed: false });
  deepStrictEqual(log, [['row', 1, false], ['row', 2, true]]);
});

test('shift+click on a cell extends unless a gate is armed; plain click is left to the caller', () => {
  const { view, log } = setup();
  strictEqual(view.pointerDown({}, at(1, 1), { armed: false }), false);
  strictEqual(view.pointerDown({ shiftKey: true }, at(1, 1), { armed: true }), false);
  strictEqual(view.pointerDown({ shiftKey: true }, at(1, 2), { armed: false }), true);
  deepStrictEqual(log, [['extend', 1, 2]]);
});

test('shift+click on a ruler column selects a column range; plain click is not consumed', () => {
  const { view, log } = setup();
  strictEqual(view.ruler({}, { x: at(2, 0).x, y: 5 }), false);
  strictEqual(view.ruler({ shiftKey: true }, { x: at(2, 0).x, y: 5 }), true);
  deepStrictEqual(log, [['col', 2, true]]);
});

test('rubber band selects intersected cells while dragging, then clears the band', () => {
  const { view, log, state } = setup();
  const a = at(0, 0);
  const b = at(1, 1);
  view.beginBand({}, a);
  view.move({ x: a.x + 1, y: a.y });
  strictEqual(log.length, 0, 'below the drag threshold nothing happens');
  view.move(b);
  deepStrictEqual(state.selection.bounds({ numQubits: 3, numColumns: 3 }), { column0: 0, column1: 1, row0: 0, row1: 1 });
  strictEqual(view.up(b), true);
  deepStrictEqual(log[log.length - 1], ['band', null]);
  strictEqual(view.up(b), false);
});

test('shift rubber band adds to the existing selection', () => {
  const { view, state } = setup();
  state.selection = Selection.ofRows(2);
  const a = at(0, 0);
  view.beginBand({ shiftKey: true }, a);
  view.move(at(0, 1));
  ok(state.selection.rows.includes(2));
  ok(state.selection.contains(0, 0));
});

test('a click without drag selects the cell, or clears over nothing', () => {
  const { view, log } = setup();
  view.beginBand({}, at(1, 1));
  view.up(at(1, 1));
  view.beginBand({}, { x: 5, y: 5 });
  view.up({ x: 5, y: 5 });
  deepStrictEqual(log.filter((l) => l[0] !== 'band'), [['cell', 1, 1], ['clear']]);
  view.beginBand({}, at(1, 1));
  view.cancel();
  strictEqual(view.up(at(1, 1)), false);
});

test('context menu selects what is under the pointer and opens the matching menu', () => {
  const { view, log, menus } = setup({ gateAt: (c, r) => c === 0 && r === 0 });
  const ev = (p) => ({ offsetX: p.x, offsetY: p.y, clientX: 100, clientY: 200, preventDefault() {} });
  view.contextMenu(ev(labelAt(1)));
  view.contextMenu(ev({ x: at(2, 0).x, y: 5 }));
  view.contextMenu(ev(at(0, 0)));
  view.contextMenu(ev(at(1, 2)));
  view.contextMenu(ev(at(6, 1)));
  deepStrictEqual(menus.map((m) => m[0]), ['row', 'column', 'gate', 'canvas', 'canvas']);
  deepStrictEqual(menus[0].slice(1), [100, 200]);
  deepStrictEqual(log.map((l) => l[0]), ['row', 'col', 'gate', 'cell', 'cell']);
});

test('right-click inside a multi selection keeps it; keyboard menu anchors at the selection', () => {
  const { view, state, menus, log } = setup();
  state.selection = Selection.ofRect(0, 0, 1, 1);
  state.hasGates = true;
  view.contextMenu({ offsetX: at(1, 1).x, offsetY: at(1, 1).y, clientX: 0, clientY: 0, preventDefault() {} });
  strictEqual(menus[0][0], 'gate');
  strictEqual(log.length, 0);
  view.openForSelection();
  deepStrictEqual(menus[1], ['gate', 10 + at(0, 0).x, 20 + at(0, 0).y]);
});

test('registers a contextmenu listener on the canvas', () => {
  const { listeners } = setup();
  strictEqual(typeof listeners.contextmenu, 'function');
});
