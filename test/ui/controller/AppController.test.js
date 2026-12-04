import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs during simulation.
import '../../../src/_main.js';

function makeElement() {
  const listeners = new Map();
  const el = {
    textContent: '',
    className: '',
    style: {},
    dataset: {},
    appendChild(child) { return child; },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    closest() { return null; },
    getContext() { return {}; },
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
  }
}

function buildApp() {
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
  return { app, canvasEl, paletteEl, inspectorEl, codeEl, statusEl, interaction };
}

test('controller: constructor initializes a 2-qubit circuit', () => {
  const { app } = buildApp();
  strictEqual(app.numQubits, 2);
  strictEqual(app.currentCircuit.columns.length, 0);
  strictEqual(app.shots, 1024);
});

test('controller: notify invokes render, inspector, and code callbacks', () => {
  const { app } = buildApp();
  let renderCalls = 0, inspectorCalls = 0, codeCalls = 0;
  app.onRender(() => { renderCalls += 1; });
  app.onInspector(() => { inspectorCalls += 1; });
  app.onCode(() => { codeCalls += 1; });
  app.notify();
  strictEqual(renderCalls, 1);
  strictEqual(inspectorCalls, 1);
  strictEqual(codeCalls, 1);
});

test('controller: currentCircuit getter returns the active circuit', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.currentCircuit.numQubits, 2);
  strictEqual(app.currentCircuit.columns.length, 1);
});

test('controller: numQubits getter reflects circuit rows', () => {
  const { app } = buildApp();
  strictEqual(app.numQubits, 2);
  app.addQubitRow();
  strictEqual(app.numQubits, 3);
});

test('controller: catalog getter returns gate entries', () => {
  const { app } = buildApp();
  strictEqual(Array.isArray(app.catalog), true);
  ok(app.catalog.some((e) => e.name === 'H'));
});

test('controller: canUndo and canRedo reflect history state', () => {
  const { app } = buildApp();
  strictEqual(app.canUndo, false);
  strictEqual(app.canRedo, false);
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.canUndo, true);
  app.undo();
  strictEqual(app.canUndo, false);
  strictEqual(app.canRedo, true);
  app.redo();
  strictEqual(app.canRedo, false);
});

test('controller: setStatus updates the status element', () => {
  const { app, statusEl } = buildApp();
  app.setStatus('Test status message');
  strictEqual(statusEl.textContent, 'Test status message');
});

test('controller: undo and redo restore circuit state', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'CNOT');
  strictEqual(app.currentCircuit.columns.length, 2);
  const undone = app.undo();
  strictEqual(undone.columns.length, 1);
  strictEqual(app.currentCircuit.columns.length, 1);
  const redone = app.redo();
  strictEqual(redone.columns.length, 2);
  strictEqual(app.currentCircuit.columns.length, 2);
});

test('controller: encodeURL and decodeURL round-trip', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const url = app.encodeURL();
  ok(typeof url === 'string' && url.length > 0);
  const app2 = new AppController({
    history: new History(),
    interaction: new Interaction(),
    catalog: gateCatalog(),
    theme: null,
    Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(),
    codeEl: makeElement(), statusEl: makeElement(),
  });
  const result = app2.decodeURL(url);
  strictEqual(result.ok, true);
  ok(app.currentCircuit.isEqualTo(app2.currentCircuit));
});

test('controller: getPointer and setPointer', () => {
  const { app } = buildApp();
  app.setPointer(10, 20);
  const ptr = app.getPointer();
  strictEqual(ptr.x, 10);
  strictEqual(ptr.y, 20);
});

test('controller: getSelectedEntry, setSelectedEntry, clearSelection, getSelectedCell', () => {
  const { app } = buildApp();
  const entry = app.catalog.find((e) => e.name === 'H');
  app.setSelectedEntry(entry);
  strictEqual(app.getSelectedEntry(), entry);
  strictEqual(app.getSelectedCell(), null);
  app.clearSelection();
  strictEqual(app.getSelectedEntry(), null);
  strictEqual(app.getSelectedCell(), null);
});

test('controller: getQubitLimitStatus returns allowed, advisory, maxQubits', () => {
  const { app } = buildApp();
  const status = app.getQubitLimitStatus(2);
  strictEqual(status.allowed, true);
  strictEqual(status.maxQubits, 20);
  strictEqual(status.advisory, null);
  const overLimit = app.getQubitLimitStatus(21);
  strictEqual(overLimit.allowed, false);
  strictEqual(overLimit.maxQubits, 20);
  strictEqual(overLimit.advisory, null);
});

// ---- P0-14: public controller API immutability -----------------------------

test('controller: currentCircuit returns a frozen safe facade', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  const circuit = app.currentCircuit;
  ok(Object.isFrozen(circuit), 'currentCircuit must be frozen');
  strictEqual(circuit.numQubits, 2);
  strictEqual(circuit.columns.length, 1);
});

test('controller: getStepTrace returns a copied immutable snapshot', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  const snap = app.getStepTrace();
  ok(snap !== null, 'getStepTrace must return a snapshot');
  ok(Object.isFrozen(snap), 'snapshot must be frozen');
  ok(Object.isFrozen(snap.currentState), 'currentState must be frozen');
  strictEqual(snap.step, snap.scheduleLength);
  strictEqual(snap.numQubits, 2);
});

test('controller: getStepTrace snapshot is independent of later trace steps', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  const snap = app.getStepTrace();
  const probBefore = snap.currentState.probability(0);
  // Advance the trace to the end (already at end after simulate) and then
  // reset; the snapshot must not reflect later mutations.
  app.reset();
  const probAfter = snap.currentState.probability(0);
  strictEqual(probAfter, probBefore, 'snapshot probabilities must not change after trace reset');
});

test('controller: private fields are not exposed through public getters', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  // The public currentCircuit getter returns a frozen Circuit (safe facade),
  // never a mutable internal reference that consumers could corrupt.
  const circuit = app.currentCircuit;
  strictEqual(Object.isFrozen(circuit), true);
  strictEqual(circuit.numQubits, 2);
  // getStepTrace snapshot is also frozen.
  app.simulate();
  const snap = app.getStepTrace();
  strictEqual(Object.isFrozen(snap), true);
  strictEqual(Object.isFrozen(snap.currentState), true);
});


test('controller: with a status listener only errors toast, everything is delivered', () => {
  const { app, statusEl } = buildApp();
  const seen = [];
  app.onStatus((msg, level) => seen.push([msg, level]));
  app.setStatus('Undo.');
  strictEqual(statusEl.textContent, '', 'info messages do not toast once an Output log listens');
  app.setStatus('Invalid JSON: nope');
  strictEqual(statusEl.textContent, 'Invalid JSON: nope');
  strictEqual(seen.length, 2);
  strictEqual(seen[0][1], 'info');
  strictEqual(seen[1][1], 'error');
});

test('controller: an error toast is reported active and hands its text on when dismissed', () => {
  const { app, statusEl } = buildApp();
  const gone = [];
  app.onStatus(() => {});
  app.onToastDismiss((text) => gone.push(text));
  strictEqual(app.toastActive, false);
  app.setStatus('Invalid JSON: nope');
  strictEqual(app.toastActive, true);
  app._toast.dismiss();
  strictEqual(statusEl.textContent, '');
  strictEqual(app.toastActive, false);
  deepStrictEqual(gone, ['Invalid JSON: nope']);
});
