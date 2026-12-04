import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { initPlacementView } from '../../../src/ui/canvas/_placementView.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { gridGeometry } from '../../../src/editor/gridGeometry.js';

function makeElement() {
  const listeners = new Map();
  const el = {
    textContent: '',
    className: '',
    style: {},
    dataset: {},
    appendChild(child) {
      return child;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    closest() {
      return null;
    },
    getContext() {
      return {};
    },
  };
  el.listeners = listeners;
  return el;
}

globalThis.window = {
  addEventListener() {},
};
globalThis.document = { createElement: () => makeElement() };

// The tests below were written for a column-0 centre at x=80; shift to the shared geometry.
const X_SHIFT = gridGeometry.snap.colOffset - 80;
const Y_SHIFT = gridGeometry.snap.rowOffset - 20;
const ENTRY = { name: 'H', arity: 1 };

function buildApp() {
  let lastPlace = null;
  let lastStatus = null;
  const app = {
    getSelectedEntry() {
      return ENTRY;
    },
    placeGateFromCell(cell, entry) {
      lastPlace = { column: cell.column, row: cell.row, name: entry.name };
      return { conflict: false };
    },
    setStatus(msg) {
      lastStatus = msg;
    },
    draw() {},
    lastPlace() {
      return lastPlace;
    },
    lastStatus() {
      return lastStatus;
    },
  };
  return app;
}

function fire(canvas, type, offsetX, offsetY) {
  const listeners = canvas.listeners.get(type);
  if (listeners) listeners[0]({ offsetX: offsetX + X_SHIFT, offsetY: offsetY + Y_SHIFT });
}

test('pointerdown + pointerup at gate center (80, 20) places at column 0, row 0', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 80, 20);
  fire(canvas, 'pointerup', 80, 20);

  const placed = app.lastPlace();
  ok(placed, 'placeGateFromCell should be invoked on pointerup');
  strictEqual(placed.column, 0, 'gate center x=80 snaps to column 0');
  strictEqual(placed.row, 0, 'gate center y=20 snaps to row 0');
  strictEqual(placed.name, 'H');
});

test('gate center (160, 20) places at column 1, row 0', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 160, 20);
  fire(canvas, 'pointerup', 160, 20);

  const placed = app.lastPlace();
  ok(placed);
  strictEqual(placed.column, 1, 'gate center x=160 snaps to column 1');
  strictEqual(placed.row, 0);
});

test('inter-column boundary (120, 20) places at column 1, row 0', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 120, 20);
  fire(canvas, 'pointerup', 120, 20);

  const placed = app.lastPlace();
  ok(placed);
  strictEqual(placed.column, 1, 'midpoint x=120 between gate centers 80 and 160 snaps to column 1');
  strictEqual(placed.row, 0);
});

test('left side of column 0 cell (40, 20) places at column 0, row 0', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 40, 20);
  fire(canvas, 'pointerup', 40, 20);

  const placed = app.lastPlace();
  ok(placed);
  ok(placed.column === 0, 'x=40 left side of column 0 cell snaps to column 0');
  strictEqual(placed.row, 0);
});

test('right side of column 0 cell (119, 20) places at column 0, row 0', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 119, 20);
  fire(canvas, 'pointerup', 119, 20);

  const placed = app.lastPlace();
  ok(placed);
  strictEqual(placed.column, 0, 'x=119 right side of column 0 cell snaps to column 0');
  strictEqual(placed.row, 0);
});

test('row center (80, 68) places at column 0, row 1', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 80, 68);
  fire(canvas, 'pointerup', 80, 68);

  const placed = app.lastPlace();
  ok(placed);
  strictEqual(placed.column, 0);
  strictEqual(placed.row, 1, 'row center y=68 snaps to row 1');
});

test('inter-row boundary (80, 44) places at column 0, row 1', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 80, 44);
  fire(canvas, 'pointerup', 80, 44);

  const placed = app.lastPlace();
  ok(placed);
  strictEqual(placed.column, 0);
  strictEqual(placed.row, 1, 'midpoint y=44 between row centers 20 and 68 snaps to row 1');
});

test('pointerup without a prior pick does not place a gate', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const app = buildApp();
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerup', 80, 20);

  strictEqual(app.lastPlace(), null, 'no placement should occur without a picked gate');
});

test('pointerup conflict shows status and does not draw', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  let drawCount = 0;
  const app = {
    getSelectedEntry() { return ENTRY; },
    placeGateFromCell() {
      return { conflict: true, reason: 'row occupied in column' };
    },
    setStatus(msg) {
      app.lastStatus = msg;
    },
    draw() { drawCount += 1; },
    lastPlace() { return null; },
  };
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 80, 20);
  fire(canvas, 'pointerup', 80, 20);

  strictEqual(app.lastStatus, 'row occupied in column', 'conflict reason surfaced via setStatus');
  strictEqual(drawCount, 0, 'draw should not be called on conflict');
});

test('dragging an existing gate moves it even with no palette selection', () => {
  const canvas = makeElement();
  const interaction = new Interaction();
  const circuit = new Circuit({
    numQubits: 2,
    columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })],
  });
  let moved = null;
  const app = {
    currentCircuit: circuit,
    getSelectedEntry() { return null; },
    moveGate(column, row, newColumn, newRow) {
      moved = { column, row, newColumn, newRow };
      return { conflict: false };
    },
    setStatus() {},
    draw() {},
    clearSelection() {},
  };
  initPlacementView(app, canvas, interaction);

  fire(canvas, 'pointerdown', 80, 20);
  fire(canvas, 'pointerup', 80, 68);

  ok(moved, 'moveGate should be invoked on pointerup');
  strictEqual(moved.column, 0);
  strictEqual(moved.row, 0);
  strictEqual(moved.newColumn, 0);
  strictEqual(moved.newRow, 1, 'row center y=68 snaps to row 1');
});

function hoverApp(gateAt) {
  const calls = { toggled: [], seeked: [], rulerHover: [], hover: [], notified: 0 };
  let hoverCell = null;
  let rulerHover = null;
  const app = {
    ...buildApp(),
    currentCircuit: {},
    setPointer() {},
    toggleColumnBreakpoint(c) { calls.toggled.push(c); },
    seekAfterColumn(c) { calls.seeked.push(c); },
    setRulerHover(c) { rulerHover = c; calls.rulerHover.push(c); },
    getRulerHover() { return rulerHover; },
    notify() { calls.notified += 1; },
    getHoverCell() { return hoverCell; },
    setHoverCell(cell) { hoverCell = cell; calls.hover.push(cell); },
  };
  const interaction = new Interaction();
  interaction.getSelectedGate = (circuit, column, row) => (gateAt(column, row) ? { gate: { name: 'H' }, conflict: false } : { conflict: true });
  return { app, calls, interaction };
}

test('clicking the ruler breakpoint strip toggles that column breakpoint and does not pick or place', () => {
  const { app, calls, interaction } = hoverApp(() => false);
  const canvas = makeElement();
  initPlacementView(app, canvas, interaction);
  const stripY = gridGeometry.rulerStrip / 2;
  canvas.listeners.get('pointerdown')[0]({ offsetX: gridGeometry.cellCenter(2, 0).x, offsetY: stripY });
  canvas.listeners.get('pointerup')[0]({ offsetX: gridGeometry.cellCenter(2, 0).x, offsetY: stripY });
  deepStrictEqual(calls.toggled, [2]);
  deepStrictEqual(calls.seeked, []);
  strictEqual(calls.notified, 1);
  strictEqual(app.lastPlace(), null);
});

test('clicking a ruler number seeks the debugger to after that column and does not toggle', () => {
  const { app, calls, interaction } = hoverApp(() => false);
  const canvas = makeElement();
  initPlacementView(app, canvas, interaction);
  const numberY = gridGeometry.rulerStrip + 4;
  canvas.listeners.get('pointerdown')[0]({ offsetX: gridGeometry.cellCenter(3, 0).x, offsetY: numberY });
  canvas.listeners.get('pointerup')[0]({ offsetX: gridGeometry.cellCenter(3, 0).x, offsetY: numberY });
  deepStrictEqual(calls.seeked, [3]);
  deepStrictEqual(calls.toggled, []);
  strictEqual(app.lastPlace(), null);
});

test('hovering the breakpoint strip sets the ruler hover column, leaving clears it', () => {
  const { app, calls, interaction } = hoverApp(() => false);
  const canvas = makeElement();
  initPlacementView(app, canvas, interaction);
  const x = gridGeometry.cellCenter(1, 0).x;
  canvas.listeners.get('pointermove')[0]({ offsetX: x, offsetY: 2 });
  deepStrictEqual(calls.rulerHover, [1]);
  canvas.listeners.get('pointermove')[0]({ offsetX: x, offsetY: gridGeometry.rulerStrip + 4 });
  deepStrictEqual(calls.rulerHover, [1, null]);
});

test('pointer hover highlights the gate under it, clears off gates, and drives the hover card', () => {
  const { app, calls, interaction } = hoverApp((column, row) => column === 1 && row === 0);
  const canvas = makeElement();
  const points = [];
  initPlacementView(app, canvas, interaction, { hoverCard: { point: (gate, key) => points.push([gate && gate.name, key]), hide() {} } });
  const centre = gridGeometry.cellCenter(1, 0);
  canvas.listeners.get('pointermove')[0]({ offsetX: centre.x, offsetY: centre.y });
  deepStrictEqual(calls.hover.at(-1), { column: 1, row: 0 });
  deepStrictEqual(points.at(-1), ['H', '1,0']);
  const empty = gridGeometry.cellCenter(0, 0);
  canvas.listeners.get('pointermove')[0]({ offsetX: empty.x, offsetY: empty.y });
  strictEqual(calls.hover.at(-1), null);
  deepStrictEqual(points.at(-1), [null, null]);
});

test('hovering a row label, the ruler strip and a control dot requests region cards', () => {
  const circuit = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 0, controls: [{ row: 2, on: true }] })] })] });
  const { app, interaction } = hoverApp(() => false);
  app.currentCircuit = circuit;
  const canvas = makeElement();
  const seen = [];
  initPlacementView(app, canvas, interaction, { hoverCard: { point: (gate, key) => seen.push([gate && gate.legend && gate.legend.title, key]), hide() {} } });
  const move = (x, y) => canvas.listeners.get('pointermove')[0]({ offsetX: x, offsetY: y });
  const g = gridGeometry;
  move(g.labelGutter / 2, g.rulerHeight + g.rowPitch + 4);
  ok(/q1/.test(seen.at(-1)[0]));
  move(g.labelGutter + 4, 2);
  ok(/breakpoint/.test(seen.at(-1)[0]));
  const dot = g.cellCenter(0, 2);
  move(dot.x, dot.y);
  ok(/Control/.test(seen.at(-1)[0]));
});
