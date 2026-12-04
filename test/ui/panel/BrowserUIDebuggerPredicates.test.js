// browser-ui-debugger-predicates.test.js - Tests for V-10 breakpoint predicate UI
// Mirrors src/ui/browser-ui-debugger-predicates.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { BrowserUIDebuggerPredicates } from '../../../src/ui/panel/BrowserUIDebuggerPredicates.js';

function makeElement() {
  const listeners = new Map();
  const el = {
    textContent: '',
    value: '',
    id: '',
    style: {},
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
  const ids = [];
  const enabledSet = new Set();
  const app = {
    setStatus() {},
    getPredicateBreakpointIds() { return [...ids]; },
    isPredicateBreakpointEnabled(id) { return enabledSet.has(id); },
    addPredicateBreakpoint(id, predicate) {
      if (ids.includes(id)) return false;
      ids.push(id);
      enabledSet.add(id);
      return true;
    },
    removePredicateBreakpoint(id) {
      const idx = ids.indexOf(id);
      if (idx === -1) return false;
      ids.splice(idx, 1);
      enabledSet.delete(id);
      return true;
    },
    setPredicateBreakpointEnabled(id, enabled) {
      if (enabled) enabledSet.add(id); else enabledSet.delete(id);
      return true;
    },
    notify() {},
    _ids: ids,
    _enabledSet: enabledSet,
  };
  return app;
}

test('initDebuggerPredicates returns { refresh }', () => {
  elements.clear();
  const app = buildApp();
  const result = BrowserUIDebuggerPredicates(app, document.getElementById('bp-predicates'));
  ok(result !== undefined);
  ok(typeof result.refresh === 'function');
});

test('initDebuggerPredicates returns { refresh: () => {} } when container missing', () => {
  elements.clear();
  const app = buildApp();
  const result = BrowserUIDebuggerPredicates(app, null);
  ok(result !== undefined);
  ok(typeof result.refresh === 'function');
});

test('Add Predicate click calls addPredicateBreakpoint', () => {
  elements.clear();
  const app = buildApp();
  let addedId = null;
  let addedPred = null;
  app.addPredicateBreakpoint = (id, pred) => { addedId = id; addedPred = pred; return true; };
  const idEl = document.getElementById('bp-predicate-id');
  const typeEl = document.getElementById('bp-predicate-type');
  const thresholdEl = document.getElementById('bp-predicate-threshold');
  const btnAdd = document.getElementById('bp-add-predicate');
  idEl.value = 'my-pred';
  typeEl.value = 'prob-gt';
  thresholdEl.value = '0.7';
  BrowserUIDebuggerPredicates(app, document.getElementById('bp-predicates'));
  btnAdd.listeners.get('click')[0]();
  strictEqual(addedId, 'my-pred');
  ok(typeof addedPred === 'function');
  ok(addedPred(new Float64Array([0.9, 0.1]), new Float64Array([0, 0]), 0) === true, 'prob > 0.7 detected');
  ok(addedPred(new Float64Array([0.5, 0.5]), new Float64Array([0, 0]), 0) === false, 'no prob > 0.7');
});

test('Enable Predicate disabled when no selection', () => {
  elements.clear();
  const app = buildApp();
  BrowserUIDebuggerPredicates(app, document.getElementById('bp-predicates'));
  const btnEnable = document.getElementById('bp-enable-predicate');
  strictEqual(btnEnable.disabled, true);
  const btnDisable = document.getElementById('bp-disable-predicate');
  strictEqual(btnDisable.disabled, true);
  const btnRemove = document.getElementById('bp-remove-predicate');
  strictEqual(btnRemove.disabled, true);
});

test('predicate prob-gt returns true when any amplitude exceeds threshold', () => {
  elements.clear();
  const app = buildApp();
  let addedPred = null;
  app.addPredicateBreakpoint = (id, pred) => { addedPred = pred; return true; };
  const idEl = document.getElementById('bp-predicate-id');
  const typeEl = document.getElementById('bp-predicate-type');
  const thresholdEl = document.getElementById('bp-predicate-threshold');
  const btnAdd = document.getElementById('bp-add-predicate');
  idEl.value = 'p1';
  typeEl.value = 'prob-gt';
  thresholdEl.value = '0.5';
  BrowserUIDebuggerPredicates(app, document.getElementById('bp-predicates'));
  btnAdd.listeners.get('click')[0]();
  const re = new Float64Array([0.9, 0.1]);
  const im = new Float64Array([0, 0]);
  ok(addedPred(re, im, 0) === true, 'prob > 0.5 detected');
  const re2 = new Float64Array([0.1, 0.1]);
  const im2 = new Float64Array([0, 0]);
  ok(addedPred(re2, im2, 0) === false, 'no prob > 0.5');
});

test('predicate step-eq matches exact step', () => {
  elements.clear();
  const app = buildApp();
  let addedPred = null;
  app.addPredicateBreakpoint = (id, pred) => { addedPred = pred; return true; };
  const idEl = document.getElementById('bp-predicate-id');
  const typeEl = document.getElementById('bp-predicate-type');
  const thresholdEl = document.getElementById('bp-predicate-threshold');
  const btnAdd = document.getElementById('bp-add-predicate');
  idEl.value = 'p2';
  typeEl.value = 'step-eq';
  thresholdEl.value = '3';
  BrowserUIDebuggerPredicates(app, document.getElementById('bp-predicates'));
  btnAdd.listeners.get('click')[0]();
  ok(addedPred(new Float64Array([0]), new Float64Array([0]), 3) === true);
  ok(addedPred(new Float64Array([0]), new Float64Array([0]), 2) === false);
});

test('initDebuggerPredicates wires controls found inside a detached container', () => {
  const inner = new Map();
  for (const id of ['bp-predicate-id', 'bp-predicate-type', 'bp-predicate-threshold', 'bp-add-predicate',
    'bp-enable-predicate', 'bp-disable-predicate', 'bp-remove-predicate', 'bp-clear-all-predicates', 'bp-predicate-list']) {
    inner.set(id, makeElement());
  }
  const container = { querySelector: (sel) => inner.get(sel.slice(1)) ?? null, appendChild() {} };
  const app = buildApp();
  let added = null;
  app.addPredicateBreakpoint = (id) => { added = id; return true; };
  inner.get('bp-predicate-id').value = 'detached';
  inner.get('bp-predicate-type').value = 'step-eq';
  inner.get('bp-predicate-threshold').value = '1';
  BrowserUIDebuggerPredicates(app, container);
  inner.get('bp-add-predicate').listeners.get('click')[0]();
  strictEqual(added, 'detached');
});

