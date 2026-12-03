// browser-ui-subcircuits.test.js - Tests for C-12 subcircuits UI
// Mirrors src/ui/browser-ui-subcircuits.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { ok } from 'assert';
import { initSubcircuits } from '../../src/ui/BrowserUISubcircuits.js';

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
  return { app: { numQubits: 2, setStatus() {} } };
}

test('initSubcircuits returns { refresh }', () => {
  const { app } = buildApp();
  const result = initSubcircuits(app, document.getElementById('gate-palette'));
  ok(result !== undefined);
  ok(typeof result.refresh === 'function');
});

export { initSubcircuits as subcircuits };
