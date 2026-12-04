// Direct-manipulation cases for placementView (split from placementView.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { initPlacementView } from '../../../src/ui/canvas/_placementView.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { gridGeometry } from '../../../src/editor/gridGeometry.js';

function makeElement() {
  const listeners = new Map();
  return {
    style: {}, listeners,
    classList: { add() {}, remove() {} },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
  };
}
const ENTRY = { name: 'H', arity: 1 };

function richApp(circuit, overrides = {}) {
  const log = { selected: [], cycles: [], moves: [], conflicts: [], armedCleared: 0, placed: 0 };
  let selectedCell = null;
  const app = {
    currentCircuit: circuit,
    getSelectedEntry: () => ENTRY,
    getSelectedCell: () => selectedCell,
    selectGate(column, row) { log.selected.push([column, row]); selectedCell = { column, row }; return {}; },
    placeGateFromCell: () => ({ conflict: false }),
    clearArmedEntry() { log.armedCleared += 1; },
    isArmSticky: () => false,
    cycleControl(column, row, controlRow) { log.cycles.push([column, row, controlRow]); return { conflict: false }; },
    moveControl(column, row, from, to) { log.moves.push([column, row, from, to]); return { conflict: false }; },
    setConflictCells(cells) { log.conflicts.push(cells); },
    setStatus() {},
    setPointer() {},
    draw() {},
    ...overrides,
  };
  return { app, log };
}
const controlledCircuit = () => new Circuit({ numQubits: 4, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 2, controls: [{ row: 0, on: true }] })] })] });
const fireAt = (canvas, type, column, row, extra = {}) => {
  const c = gridGeometry.cellCenter(column, row);
  canvas.listeners.get(type)[0]({ offsetX: c.x, offsetY: c.y, clientX: c.x, clientY: c.y, ...extra });
};

test('a placed gate stays selected and the entry is disarmed unless sticky', () => {
  const canvas = makeElement();
  const { app, log } = richApp(controlledCircuit());
  initPlacementView(app, canvas, new Interaction());
  fireAt(canvas, 'pointerdown', 1, 1);
  fireAt(canvas, 'pointerup', 1, 1);
  deepStrictEqual(log.selected.at(-1), [1, 1]);
  strictEqual(log.armedCleared, 1);

  const sticky = richApp(controlledCircuit(), { isArmSticky: () => true });
  const canvas2 = makeElement();
  initPlacementView(sticky.app, canvas2, new Interaction());
  fireAt(canvas2, 'pointerdown', 1, 1);
  fireAt(canvas2, 'pointerup', 1, 1);
  deepStrictEqual(sticky.log.selected.at(-1), [1, 1]);
  strictEqual(sticky.log.armedCleared, 0);
});

test('Alt+click in the selected gate column cycles a control; elsewhere it does not', () => {
  const canvas = makeElement();
  const { app, log } = richApp(controlledCircuit());
  initPlacementView(app, canvas, new Interaction());
  fireAt(canvas, 'pointerdown', 0, 3, { altKey: true });
  deepStrictEqual(log.cycles, []);
  app.selectGate(0, 2);
  fireAt(canvas, 'pointerdown', 0, 3, { altKey: true });
  deepStrictEqual(log.cycles, [[0, 2, 3]]);
  fireAt(canvas, 'pointerdown', 1, 3, { altKey: true });
  strictEqual(log.cycles.length, 1);
});

test('dragging a control dot to another row of its column moves that control', () => {
  const canvas = makeElement();
  const { app, log } = richApp(controlledCircuit());
  initPlacementView(app, canvas, new Interaction());
  fireAt(canvas, 'pointerdown', 0, 0);
  deepStrictEqual(log.selected.at(-1), [0, 2]);
  fireAt(canvas, 'pointermove', 0, 1);
  deepStrictEqual(log.conflicts.at(-1), []);
  fireAt(canvas, 'pointermove', 0, 2);
  deepStrictEqual(log.conflicts.at(-1), [{ column: 0, row: 2 }]);
  fireAt(canvas, 'pointerup', 0, 1);
  deepStrictEqual(log.moves, [[0, 2, 0, 1]]);
  deepStrictEqual(log.conflicts.at(-1), []);
});

test('a control dragged to another column is not moved', () => {
  const canvas = makeElement();
  const { app, log } = richApp(controlledCircuit());
  initPlacementView(app, canvas, new Interaction());
  fireAt(canvas, 'pointerdown', 0, 0);
  fireAt(canvas, 'pointerup', 1, 1);
  deepStrictEqual(log.moves, []);
});

test('hovering an occupied cell with an armed gate reports a conflict cell', () => {
  const canvas = makeElement();
  const { app, log } = richApp(controlledCircuit(), { getSelectedCell: () => null });
  const interaction = new Interaction();
  initPlacementView(app, canvas, interaction);
  fireAt(canvas, 'pointerdown', 1, 3);
  fireAt(canvas, 'pointermove', 0, 2);
  deepStrictEqual(log.conflicts.at(-1), [{ column: 0, row: 2 }]);
  fireAt(canvas, 'pointermove', 1, 1);
  deepStrictEqual(log.conflicts.at(-1), []);
});

test('palette drag: drop on a canvas cell places; drop outside cancels and disarms', () => {
  const canvas = makeElement();
  canvas.getBoundingClientRect = () => ({ left: 100, top: 50, right: 900, bottom: 650 });
  const placed = [];
  const { app, log } = richApp(controlledCircuit(), { placeGateFromCell: (cell, entry) => { placed.push([cell.column, cell.row, entry.name]); return { conflict: false }; } });
  const interaction = new Interaction();
  const view = initPlacementView(app, canvas, interaction);
  const c = gridGeometry.cellCenter(2, 1);
  view.beginPaletteDrag(ENTRY, 10, 10);
  strictEqual(interaction.phase, 'picked');
  view.movePaletteDrag(100 + c.x, 50 + c.y);
  view.endPaletteDrag(100 + c.x, 50 + c.y);
  deepStrictEqual(placed, [[2, 1, 'H']]);
  deepStrictEqual(log.selected.at(-1), [2, 1]);
  strictEqual(interaction.phase, 'idle');

  view.beginPaletteDrag(ENTRY, 10, 10);
  view.endPaletteDrag(5, 5);
  strictEqual(placed.length, 1);
  strictEqual(interaction.phase, 'idle');
  strictEqual(log.armedCleared, 2);
});

test('deferred readouts: hovering the gutter shows the not-computed hint and a click computes them', () => {
  const canvas = makeElement();
  let computed = 0;
  const { app, log } = richApp(controlledCircuit(), {
    readoutsDeferred: () => true, currentReadouts: () => null, enableHeavyReadouts() { computed += 1; }, setHoverCell() {},
  });
  const cards = [];
  initPlacementView(app, canvas, new Interaction(), { hoverCard: { point: (info, key) => cards.push([info, key]), hide() {} } });
  const columns = Math.max(app.currentCircuit.columns.length, gridGeometry.minColumns);
  const x = gridGeometry.gridEndX(columns) + 20;
  const y = gridGeometry.cellCenter(0, 1).y;
  canvas.listeners.get('pointermove')[0]({ offsetX: x, offsetY: y, clientX: x, clientY: y });
  strictEqual(cards.at(-1)[1], 'readout,1');
  strictEqual(cards.at(-1)[0].legend.description.includes('click to compute'), true);
  canvas.listeners.get('pointerdown')[0]({ offsetX: x, offsetY: y, clientX: x, clientY: y });
  strictEqual(computed, 1);
  strictEqual(log.selected.length, 0, 'the click does not select a gate');
});
