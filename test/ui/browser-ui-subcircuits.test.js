// browser-ui-subcircuits.test.js - Tests for C-12 subcircuits UI
// Mirrors src/ui/browser-ui-subcircuits.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { initSubcircuits, placeSubcircuit } from '../../src/ui/browser-ui-subcircuits.js';
import { Circuit } from '../../src/circuit/Circuit.js';

function makeElement() {
  const el = {
    textContent: '', style: {}, id: '', value: '',
    addEventListener() {}, removeEventListener() {}, appendChild(child) { return child; },
  };
  return el;
}

globalThis.window = { addEventListener() {} };
globalThis.document = {
  createElement: () => makeElement(),
  getElementById() { return makeElement(); },
};

function buildApp() {
  const holder = { placed: null };
  const app = {
    numQubits: 2,
    setStatus() {},
    placeSubcircuitCircuit(circuit) { holder.placed = circuit; },
    currentCircuit: new Circuit({ numQubits: 2, columns: [] }),
  };
  return { app, holder };
}

test('initSubcircuits returns { refresh }', () => {
  const { app } = buildApp();
  const result = initSubcircuits(app, document.getElementById('gate-palette'));
  ok(result !== undefined);
  ok(typeof result.refresh === 'function');
});

test('placeSubcircuit expands Bell definition into two gates', () => {
  const { app, holder } = buildApp();
  const entry = {
    name: 'Bell',
    definition: [
      { name: 'H', target: 0, controls: [], column: 0 },
      { name: 'CNOT', target: 1, controls: [{ row: 0, on: true }], column: 1 },
    ],
  };
  const result = placeSubcircuit(app, 0, 0, entry);
  strictEqual(result.conflict, false);
  ok(holder.placed !== null, 'circuit was placed');
  strictEqual(holder.placed.numQubits, 2);
  strictEqual(holder.placed.columns.length, 2);
  strictEqual(holder.placed.columns[0].gates.length, 1);
  strictEqual(holder.placed.columns[0].gates[0].name, 'H');
  strictEqual(holder.placed.columns[0].gates[0].target, 0);
  strictEqual(holder.placed.columns[1].gates.length, 1);
  strictEqual(holder.placed.columns[1].gates[0].name, 'CNOT');
  strictEqual(holder.placed.columns[1].gates[0].target, 1);
  deepStrictEqual(holder.placed.columns[1].gates[0].controls, [{ row: 0, on: true }]);
});

test('placeSubcircuit rejects empty definition', () => {
  const { app } = buildApp();
  const result = placeSubcircuit(app, 0, 0, { name: 'Empty', definition: [] });
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'empty-definition');
});

test('placeSubcircuit rejects out-of-range rows', () => {
  const { app } = buildApp();
  const entry = {
    name: 'OOB',
    definition: [
      { name: 'H', target: 0, controls: [], column: 0 },
      { name: 'X', target: 5, controls: [], column: 1 },
    ],
  };
  const result = placeSubcircuit(app, 0, 0, entry);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'out-of-range');
});

test('placeSubcircuit offsets rows from selected cell', () => {
  const { app, holder } = buildApp();
  app.numQubits = 3;
  app.currentCircuit = new Circuit({ numQubits: 3, columns: [] });
  const entry = {
    name: 'Bell',
    definition: [
      { name: 'H', target: 0, controls: [], column: 0 },
      { name: 'CNOT', target: 1, controls: [{ row: 0, on: true }], column: 1 },
    ],
  };
  const result = placeSubcircuit(app, 0, 1, entry);
  strictEqual(result.conflict, false);
  strictEqual(holder.placed.columns[0].gates[0].target, 1);
  strictEqual(holder.placed.columns[1].gates[0].target, 2);
  strictEqual(holder.placed.columns[1].gates[0].controls[0].row, 1);
});

test('placeSubcircuit places gates across multiple columns', () => {
  const { app, holder } = buildApp();
  app.numQubits = 2;
  app.currentCircuit = new Circuit({ numQubits: 2, columns: [] });
  const entry = {
    name: 'MultiCol',
    definition: [
      { name: 'H', target: 0, controls: [], column: 0 },
      { name: 'X', target: 1, controls: [], column: 1 },
    ],
  };
  const result = placeSubcircuit(app, 0, 0, entry);
  strictEqual(result.conflict, false);
  strictEqual(holder.placed.columns.length, 2);
  strictEqual(holder.placed.columns[0].gates[0].name, 'H');
  strictEqual(holder.placed.columns[1].gates[0].name, 'X');
});

export { initSubcircuits as subcircuits, placeSubcircuit };
