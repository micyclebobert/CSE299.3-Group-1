// browser-ui-gate-controls.test.js - Tests for E-04/E-05 gate controls UI
// Mirrors src/ui/browser-ui-gate-controls.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { BrowserUIGateControls } from '../../src/ui/BrowserUIGateControls.js';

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
  const result = BrowserUIGateControls(app, document.getElementById('gate-properties'));
  ok(result !== undefined, 'returns an object');
  ok(typeof result.refresh === 'function', 'has refresh');
  ok(typeof result.hide === 'function', 'has hide');
});

test('initGateControls returns undefined when propsEl is missing', () => {
  elements.clear();
  const { app } = buildApp();
  const result = BrowserUIGateControls(app, null);
  strictEqual(result, undefined);
});

test('refresh hides panel when no gate is selected', () => {
  elements.clear();
  const { app } = buildApp();
  const propsEl = document.getElementById('gate-properties');
  propsEl.style.display = '';
  const result = BrowserUIGateControls(app, propsEl);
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
  const result = BrowserUIGateControls(app, propsEl);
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
  const result = BrowserUIGateControls(app, propsEl);
  result.hide();
  strictEqual(propsEl.style.display, 'none');
});

test('Apply in degree mode passes radians once and shows the applied value in degrees', () => {
  elements.clear();
  let call = null;
  const rx = { name: 'Rx', target: 0, controls: [], thetaRad: 0 };
  const app = {
    numQubits: 2,
    setStatus() {},
    setControlCount() { return { conflict: false }; },
    toggleControl() { return { conflict: false }; },
    toggleAntiControl() { return { conflict: false }; },
    setGateParameter(col, row, theta, useDegrees) {
      call = { col, row, theta, useDegrees };
      rx.thetaRad = theta;
      return { conflict: false };
    },
    getSelectedEntry() { return { name: 'Rx', parameterized: true }; },
    getSelectedCell() { return { column: 0, row: 0 }; },
    currentCircuit: { columns: [{ gates: [rx] }] },
  };
  const result = BrowserUIGateControls(app, document.getElementById('gate-properties'));
  result.refresh();
  document.getElementById('prop-unit-label').listeners.get('click')[0]();
  const thetaEl = document.getElementById('prop-theta');
  thetaEl.value = '90';
  thetaEl.listeners.get('input')[0]();
  document.getElementById('prop-apply').listeners.get('click')[0]();
  ok(call !== null, 'setGateParameter was called');
  ok(Math.abs(call.theta - Math.PI / 2) < 1e-12, `expected pi/2 radians, got ${call.theta}`);
  ok(!call.useDegrees, 'the controller must not convert a second time');
  ok(Math.abs(Number.parseFloat(thetaEl.value) - 90) < 1e-3, `field should show degrees, got ${thetaEl.value}`);
});

export { BrowserUIGateControls };
