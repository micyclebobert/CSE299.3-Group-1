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

import { BrowserUIAI } from '../../src/ui/BrowserUIAI.js';

test('initAIViews is a function', () => {
  strictEqual(typeof BrowserUIAI, 'function');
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
  BrowserUIAI(app, null, { value: '' }, builderOutputEl, { textContent: '' }, { value: '' }, () => {}, undefined, undefined, undefined);
  globalThis.document.getElementById = original;
  strictEqual(capturedId, 'btn-build');
  strictEqual(btn.disabled, true);
  strictEqual(builderOutputEl.textContent, 'AI Builder unavailable.');
});

test('AI Builder applies the circuit when the build snapshot has status ok', async () => {
  const handlers = {};
  const realGet = globalThis.document.getElementById;
  globalThis.document.getElementById = (id) => {
    const el = realGet(id);
    el.addEventListener = () => {};
    if (id === 'btn-build') el.addEventListener = (type, fn) => { handlers[type] = fn; };
    return el;
  };
  const builtCircuit = { numQubits: 2, columns: [] };
  let applied = null;
  const app = {
    aiBuilder: {
      numQubits: 2,
      model: 'test-model',
      onChange() {},
      setPrompt() {},
      setModel() {},
      setNumQubits() {},
      async build() {
        return { status: 'ok', circuit: builtCircuit, cacheHit: false, error: null };
      },
    },
    currentCircuit: { columns: [] },
    getQubitLimitStatus: () => ({ allowed: true, maxQubits: 20 }),
    applyCircuit(c) { applied = c; return { conflict: false }; },
    draw() {},
    serialize: () => '{}',
    setStatus() {},
  };
  const out = { textContent: '' };
  const confirmEl = { textContent: '' };
  try {
    BrowserUIAI(app, null, { value: 'bell' }, out, confirmEl, { value: '' }, () => {}, undefined, undefined, undefined, () => {});
    await handlers.click();
  } finally {
    globalThis.document.getElementById = realGet;
  }
  strictEqual(applied, builtCircuit);
  strictEqual(out.textContent, 'Circuit applied to editor.');
  ok(confirmEl.textContent.includes('test-model'));
});
