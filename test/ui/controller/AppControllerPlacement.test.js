import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import '../../../src/_main.js';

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

const windowListeners = new Map();
globalThis.window = {
  addEventListener(type, listener) {
    if (!windowListeners.has(type)) windowListeners.set(type, []);
    windowListeners.get(type).push(listener);
  },
};
globalThis.document = { createElement: () => makeElement() };

class MockInspector {
  constructor(stepTrace) {
    this._stepTrace = stepTrace;
    this.renderCalls = 0;
    this.render = () => {
      this.renderCalls += 1;
    };
    this.purity = { linearEntropy: () => 0 };
    this.bloch = { vector: () => ({ x: 0, y: 0, z: 0 }) };
  }
  probabilities() {
    return new Float64Array(4);
  }
  amplitudes() {
    return [];
  }
  ketLabels() {
    return [];
  }
}

const GEOMETRY = { colPitch: 80, rowPitch: 48, colOffset: 80, rowOffset: 20 };

function buildApp() {
  let renderCbCalls = 0;
  let inspectorCbCalls = 0;
  let codeCbCalls = 0;
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  const statusEl = makeElement();
  const interaction = new Interaction();
  const app = new AppController({
    history: new History(),
    interaction,
    catalog: gateCatalog(),
    theme: null,
    Inspector: MockInspector,
    canvasEl,
    paletteEl,
    inspectorEl,
    codeEl,
    statusEl,
  });
  app.onRender(() => {
    renderCbCalls += 1;
  });
  app.onInspector(() => {
    inspectorCbCalls += 1;
    app._inspector.render();
  });
  app.onCode(() => {
    codeCbCalls += 1;
  });
  return {
    app,
    canvasEl,
    paletteEl,
    inspectorEl,
    codeEl,
    statusEl,
    interaction,
    get renderCbCalls() {
      return renderCbCalls;
    },
    get inspectorCbCalls() {
      return inspectorCbCalls;
    },
    get codeCbCalls() {
      return codeCbCalls;
    },
    get inspectorRenderCalls() {
      return app._inspector ? app._inspector.renderCalls : 0;
    },
  };
}

test('places H at column 0, row 0 on pointerdown then pointerup and notifies render inspector code', () => {
  const ctx = buildApp();
  const { app, interaction } = ctx;
  const entry = app.catalog.find((e) => e.name === 'H');
  ok(entry);

  app._selectedEntry = entry;
  strictEqual(app.getSelectedEntry(), entry);

  interaction.pick(entry, 80, 20);
  const cell = interaction.snap(80, 20, GEOMETRY);
  strictEqual(cell.column, 0);
  strictEqual(cell.row, 0);
  const result = app.placeGateFromCell(cell, entry);
  strictEqual(result.conflict, false);

  const circuit = app.currentCircuit;
  strictEqual(circuit.numQubits, 2);
  strictEqual(circuit.columns.length, 1);
  strictEqual(circuit.columns[0].gates.length, 1);
  strictEqual(circuit.columns[0].gates[0].name, 'H');
  strictEqual(circuit.columns[0].gates[0].target, 0);
  strictEqual(circuit.columns[0].gates[0].controls.length, 0);

  strictEqual(ctx.renderCbCalls, 2);
  strictEqual(ctx.inspectorCbCalls, 1);
  strictEqual(ctx.codeCbCalls, 1);
  strictEqual(ctx.inspectorRenderCalls, 1);
  strictEqual(app.canUndo, true);

  const undone = app.undo();
  strictEqual(undone.columns.length, 0);
  strictEqual(app.canUndo, false);
});

test('placement at column 2 creates 3 columns with empty gap columns', () => {
  const ctx = buildApp();
  const { app, interaction } = ctx;
  const entry = app.catalog.find((e) => e.name === 'H');
  app._selectedEntry = entry;

  interaction.pick(entry, 240, 20);
  const cell = interaction.snap(240, 20, GEOMETRY);
  strictEqual(cell.column, 2);
  strictEqual(cell.row, 0);
  const result = app.placeGateFromCell(cell, entry);
  strictEqual(result.conflict, false);

  const circuit = app.currentCircuit;
  strictEqual(circuit.columns.length, 3);
  strictEqual(circuit.columns[0].gates.length, 0);
  strictEqual(circuit.columns[1].gates.length, 0);
  strictEqual(circuit.columns[2].gates.length, 1);
  strictEqual(circuit.columns[2].gates[0].name, 'H');
  strictEqual(circuit.columns[2].gates[0].target, 0);
  strictEqual(app.canUndo, true);
  strictEqual(ctx.renderCbCalls, 2);
  strictEqual(ctx.inspectorCbCalls, 1);
  strictEqual(ctx.codeCbCalls, 1);
});

test('invalid coordinates conflict and leave circuit unchanged', () => {
  const { app, statusEl } = buildApp();

  strictEqual(app.placeGateAt(-1, 0, 'H').conflict, true);
  strictEqual(app.placeGateAt(0, -1, 'H').conflict, true);
  strictEqual(app.placeGateAt(0, 2, 'H').conflict, true);
  strictEqual(app.currentCircuit.columns.length, 0, 'no column created on invalid coordinates');
  ok(statusEl.textContent.includes('Invalid'));
});

test('placeGateAt allows gap columns when column exceeds current length', () => {
  const { app } = buildApp();
  const result = app.placeGateAt(1, 0, 'H');
  strictEqual(result.conflict, false, 'gap column placement should not conflict');
  strictEqual(app.currentCircuit.columns.length, 2, 'gap column + gate column created');
  strictEqual(app.currentCircuit.columns[0].gates.length, 0, 'column 0 is an empty gap');
  strictEqual(app.currentCircuit.columns[1].gates[0].name, 'H', 'column 1 holds the gate');
});

test('CNOT placement via pointer flow allocates control to a non-target row', () => {
  const ctx = buildApp();
  const { app, interaction } = ctx;
  const entry = app.catalog.find((e) => e.name === 'CNOT');
  app._selectedEntry = entry;

  interaction.pick(entry, 80, 20);
  const cell = interaction.snap(80, 20, GEOMETRY);
  const result = app.placeGateFromCell(cell, entry);
  strictEqual(result.conflict, false);

  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(gate.name, 'CNOT');
  strictEqual(gate.target, 0);
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 1);
  strictEqual(gate.controls[0].on, true);
  strictEqual(app.canUndo, true);
  strictEqual(ctx.renderCbCalls, 2);
  strictEqual(ctx.inspectorCbCalls, 1);
  strictEqual(ctx.codeCbCalls, 1);
});

// ---------------------------------------------------------------------------
// Subcircuit boxes
// ---------------------------------------------------------------------------

const bellEntry = (app) => app.catalog.find((e) => e.name === 'Bell');

test('placeSubcircuitAt drops one box spanning the definition rows', () => {
  const { app } = buildApp();
  app.resetCircuit(4);
  const result = app.placeSubcircuitAt(0, 1, bellEntry(app));
  strictEqual(result.conflict, false);
  const gate = app.currentCircuit.columns[0].gates[0];
  strictEqual(app.currentCircuit.columns[0].gates.length, 1);
  strictEqual(gate.subcircuit, 'Bell');
  strictEqual(gate.target, 1);
  strictEqual(gate.rowSpan, 2);
  ok(app.currentCircuit.subcircuits.Bell);
});

test('placing a subcircuit over an occupied row reports a conflict instead of throwing', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  strictEqual(app.placeGateAt(0, 0, 'H').conflict, false);
  const before = app.currentCircuit;
  const result = app.placeSubcircuitAt(0, 0, bellEntry(app));
  strictEqual(result.conflict, true);
  strictEqual(app.currentCircuit, before);
  strictEqual(app.placeSubcircuitAt(0, 1, bellEntry(app)).conflict, true);
  strictEqual(app.currentCircuit, before);
  strictEqual(app.placeSubcircuitAt(1, 1, bellEntry(app)).conflict, false);
});

test('placing a subcircuit past the last row is rejected with a status message', () => {
  const { app, statusEl } = buildApp();
  app.resetCircuit(3);
  const result = app.placeSubcircuitAt(0, 2, bellEntry(app));
  strictEqual(result.conflict, true);
  ok(statusEl.textContent.length > 0);
  strictEqual(app.currentCircuit.columns.length, 0);
});

test('a plain gate cannot share a column with a collapsed multi-step box', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeSubcircuitAt(0, 0, bellEntry(app));
  strictEqual(app.placeGateAt(0, 1, 'X').conflict, true);
  strictEqual(app.placeGateAt(0, 2, 'X').conflict, true);
  strictEqual(app.placeGateAt(1, 2, 'X').conflict, false);
});

test('selecting any covered row selects the whole box; delete removes it as one unit', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeSubcircuitAt(0, 0, bellEntry(app));
  const sel = app.selectGate(0, 1);
  strictEqual(sel.conflict, false);
  strictEqual(sel.gate.subcircuit, 'Bell');
  strictEqual(app.getSelectedGateEntry().subcircuitName, 'Bell');
  strictEqual(app.getSelectedEntry(), null, 'selecting a placed gate must not arm it for placement');
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 1 });
  strictEqual(app.deleteGate(0, 1).conflict, false);
  strictEqual(app.currentCircuit.columns.every((c) => c.gates.length === 0), true, 'the box is gone');
  strictEqual(app.currentCircuit.columns.length, 0, 'the column it emptied is trimmed, so the end marker moves back');
});

test('moveGate moves a whole box and rejects overlapping moves', () => {
  const { app } = buildApp();
  app.resetCircuit(4);
  app.placeSubcircuitAt(0, 0, bellEntry(app));
  app.placeGateAt(1, 3, 'H');
  const before = app.currentCircuit;
  // Grabbed by its second row (row 1), dropped on row 3: the box top lands on row 2.
  strictEqual(app.moveGate(0, 1, 1, 3).conflict, true, 'collapsed, the box needs an empty column');
  strictEqual(app.moveGate(0, 1, 2, 4).conflict, true, 'the box would run past the last row');
  strictEqual(app.currentCircuit, before);
  strictEqual(app.moveGate(0, 1, 2, 1).conflict, false, 'same grab row keeps the box top on row 0');
  const moved = app.currentCircuit.columns[2].gates.find((g) => g.subcircuit === 'Bell');
  strictEqual(moved.target, 0);
  strictEqual(moved.rowSpan, 2);
  strictEqual(app.currentCircuit.columns[0].gates.length, 0);
});

test('the ruler highlight is the last applied editor column (none inside the first box)', () => {
  const { app } = buildApp();
  app.resetCircuit(3);
  app.placeSubcircuitAt(0, 0, bellEntry(app));
  app.placeGateAt(1, 2, 'X');
  app._stepTrace.seek(0);
  strictEqual(app.getCurrentVirtualColumn(), -1, 'nothing applied yet');
  app._stepTrace.seek(1);
  strictEqual(app.getCurrentVirtualColumn(), -1, 'still inside the box: its column is not complete');
  app._stepTrace.seek(2);
  strictEqual(app.getCurrentVirtualColumn(), 0, 'box column complete');
  app._stepTrace.seek(3);
  strictEqual(app.getCurrentVirtualColumn(), app.currentCircuit.columns.length - 1, 'end: last column applied');
});

test('keyboard placement works with no preceding pointer pick (interaction idle)', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  const entry = app.findEntry('H');
  strictEqual(app.placeGateFromCell({ column: 0, row: 1 }, entry).conflict, false);
  strictEqual(app.currentCircuit.columns[0].gates[0].target, 1);
});

test('clearArmedEntry keeps the selected cell; clearSelection drops both; both notify listeners', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  let changes = 0;
  app.onChange(() => { changes += 1; });
  app.selectGate(0, 0);
  app.setSelectedEntry(app.findEntry('X'));
  app.clearArmedEntry();
  strictEqual(app.getSelectedEntry(), null);
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 0 });
  app.clearSelection();
  strictEqual(app.getSelectedCell(), null);
  ok(changes >= 3, `expected change events, got ${changes}`);
});

test('a circuit change drops a selection whose gate no longer exists but keeps a valid one', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  app.selectGate(0, 0);
  app.placeGateAt(1, 1, 'X');
  deepStrictEqual(app.getSelectedCell(), { column: 0, row: 0 });
  app.undo();
  app.undo();
  strictEqual(app.getSelectedCell(), null);
});

test('resetHistory makes the current circuit the undo baseline', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  app.resetHistory();
  strictEqual(app.canUndo, false);
  app.placeGateAt(1, 0, 'X');
  strictEqual(app.canUndo, true);
});

test('view scale maps canvas pixels back to world pixels and ignores invalid values', () => {
  const { app } = buildApp();
  app.setViewScale(2);
  deepStrictEqual(app.canvasToWorld(200, 100), { x: 100, y: 50 });
  app.setViewScale(0);
  strictEqual(app.viewScale, 1);
  app.setViewScale(NaN);
  deepStrictEqual(app.canvasToWorld(30, 40), { x: 30, y: 40 });
});

test('previewPlacementConflict reports occupied rows without changing the circuit', () => {
  const { app } = buildApp();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  const before = app.currentCircuit;
  strictEqual(app.previewPlacementConflict(app.findEntry('X'), 0, 0), true);
  strictEqual(app.previewPlacementConflict(app.findEntry('X'), 0, 1), false);
  strictEqual(app.previewPlacementConflict(app.findEntry('X'), 0, 5), true);
  strictEqual(app.currentCircuit, before);
});
test('placeGateAt rejects invalid coordinates and padding matches the drop path', () => {
  const { app } = buildApp();
  const before = app.currentCircuit;
  for (const [c, r] of [[-1, 0], [NaN, 0], [Infinity, 0], [0.5, 0], [0, NaN], [0, 0.5], [0, -1], [0, app.numQubits]]) {
    strictEqual(app.placeGateAt(c, r, 'H').conflict, true, `column=${c} row=${r}`);
  }
  ok(app.currentCircuit.isEqualTo(before));
  const [a, b] = [buildApp().app, buildApp().app];
  a.placeGateAt(4, 0, 'H');
  b.placeGateFromCell({ column: 4, row: 0 }, b.findEntry('H'));
  strictEqual(a.currentCircuit.columns.length, 5);
  ok(a.currentCircuit.isEqualTo(b.currentCircuit));
});
