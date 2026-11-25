import { test } from 'node:test';
import { strictEqual, ok } from 'assert';

globalThis.window = {
  addEventListener() {},
};
globalThis.document = {
  documentElement: { style: { setProperty() {} } },
  createElement: () => ({
    id: '',
    style: {},
    appendChild() {},
    addEventListener() {},
    classList: { add() {}, remove() {}, contains() { return false; } },
  }),
  getElementById(id) {
    return { id, disabled: false, style: {}, textContent: '', parentElement: null, appendChild() {} };
  },
  querySelectorAll() {
    return [];
  }
};
globalThis.location = { hash: '', origin: 'http://localhost/', pathname: '/' };

import { initIOAnalyzer } from '../../src/ui/browser-ui-io.js';

test('initIOAnalyzer is a function', () => {
  strictEqual(typeof initIOAnalyzer, 'function');
});

test('initIOAnalyzer with unavailable ioAnalyzer disables the button', () => {
  const app = { ioAnalyzer: undefined };
  const ioInputRowsEl = { value: '' };
  const ioOutputRowsEl = { value: '' };
  const ioOutputEl = { style: {}, textContent: '', parentElement: null };
  const btn = { disabled: false };
  const original = globalThis.document.getElementById;
  globalThis.document.getElementById = (id) => (id === 'btn-analyze' ? btn : original.call(globalThis.document, id));
  initIOAnalyzer(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl);
  globalThis.document.getElementById = original;
  strictEqual(btn.disabled, true);
  strictEqual(ioOutputEl.textContent, 'I/O Analyzer unavailable.');
});
