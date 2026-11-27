// browser-ui-gate-controls.test.js - Tests for E-04/E-05 gate controls UI
// Mirrors src/ui/browser-ui-gate-controls.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { initGateControls } from '../../src/ui/browser-ui-gate-controls.js';

function makeElement() {
  const listeners = new Map();
  const el = {
    textContent: '',
    innerHTML: '',
    className: '',
    style: {},
    dataset: {},
    value: '',
    id: '',
    disabled: false,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    appendChild(child) { return child; },
  };
  el.listeners = listeners;
  return el;
}

const elements = new Map();
globalThis.window = { addEventListener() {} };
globalThis.document = {
  createElement: () => makeElement(),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  },
};

function buildApp() {
  let status = '';
  const controls = [];
  const app = {
    numQubits: 2,
    setStatus(msg) { status = msg; },
    setControlCount() { return { conflict: false }; },
    toggleControl() { return { conflict: false }; },
    toggleAntiControl() { return { conflict: false }; },
    setGateParameter() { return { conflict: false }; },
    getSelectedEntry() { return null; },
    getSelectedCell() { return null; },
    currentCircuit: { columns: [] },
  };
  return { app, status };
}

test('initGateControls returns { refresh, hide } when all elements exist', () => {
  elements.clear();
  const { app } = buildApp();
  const result = initGateControls(app, document.getElementById('gate-properties'));
  ok(result !== undefined, 'returns an object');
  ok(typeof result.refresh === 'function', 'has refresh');
  ok(typeof result.hide === 'function', 'has hide');
});

test('initGateControls returns undefined when propsEl is missing', () => {
  elements.clear();
  const { app } = buildApp();
  const result = initGateControls(app, null);
  strictEqual(result, undefined);
});

test('refresh hides panel when no gate is selected', () => {
  elements.clear();
  const { app } = buildApp();
  const propsEl = document.getElementById('gate-properties');
  propsEl.style.display = '';
  const result = initGateControls(app, propsEl);
  result.refresh();
  strictEqual(propsEl.style.display, 'none');
});

test('prop-set-controls click calls setControlCount', () => {
  elements.clear();
  let calledWith = null;
  const app = {
    numQubits: 2,
    setStatus() {},
    setControlCount(col, row, count) { calledWith = { col, row, count }; return { conflict: false }; },
    toggleControl() { return { conflict: false }; },
    toggleAntiControl() { return { conflict: false }; },
    setGateParameter() { return { conflict: false }; },
    getSelectedEntry() { return { name: 'H', parameterized: false }; },
    getSelectedCell() { return { column: 0, row: 0 }; },
    currentCircuit: { columns: [{ gates: [{ name: 'H', target: 0, controls: [] }] }] },
  };
  const propsEl = document.getElementById('gate-properties');
  const result = initGateControls(app, propsEl);
  const countEl = document.getElementById('prop-control-count');
  countEl.value = '1';
  const btn = document.getElementById('prop-set-controls');
  btn.listeners.get('click')[0]();
  strictEqual(calledWith.count, 1);
  strictEqual(calledWith.col, 0);
  strictEqual(calledWith.row, 0);
});

test('hide sets display none', () => {
  elements.clear();
  const { app } = buildApp();
  const propsEl = document.getElementById('gate-properties');
  propsEl.style.display = '';
  const result = initGateControls(app, propsEl);
  result.hide();
  strictEqual(propsEl.style.display, 'none');
});

export { initGateControls as gateControls };
