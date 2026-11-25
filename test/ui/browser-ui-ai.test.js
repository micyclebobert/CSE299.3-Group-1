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
    return { id, disabled: false, value: '', style: {}, textContent: '', appendChild() {}, select() {}, click() {} };
  },
  querySelectorAll() {
    return [];
  }
};
globalThis.location = { hash: '', origin: 'http://localhost/', pathname: '/' };

import { initAIViews } from '../../src/ui/browser-ui-ai.js';

test('initAIViews is a function', () => {
  strictEqual(typeof initAIViews, 'function');
});

test('initAIViews with unavailable aiBuilder disables the button', () => {
  const app = { aiBuilder: undefined };
  const builderOutputEl = { textContent: '' };
  const btn = { disabled: false };
  let capturedId = null;
  const original = globalThis.document.getElementById;
  globalThis.document.getElementById = (id) => {
    capturedId = id;
    if (id === 'btn-build') return btn;
    return original.call(globalThis.document, id);
  };
  initAIViews(app, null, { value: '' }, builderOutputEl, { textContent: '' }, { value: '' }, () => {}, undefined, undefined, undefined);
  globalThis.document.getElementById = original;
  strictEqual(capturedId, 'btn-build');
  strictEqual(btn.disabled, true);
  strictEqual(builderOutputEl.textContent, 'AI Builder unavailable.');
});
