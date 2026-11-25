import { test } from 'node:test';
import { strictEqual, ok } from 'assert';

function makeStrip() {
  const listeners = new Map();
  const classes = new Set();
  const tabs = [];
  const el = {
    id: '',
    dataset: {},
    className: '',
    style: {},
    closest() {
      return null;
    },
    querySelectorAll() {
      return tabs;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    classList: {
      add(c) {
        classes.add(c);
      },
      remove(c) {
        classes.delete(c);
      },
      contains(c) {
        return classes.has(c);
      },
    },
  };
  el.listeners = listeners;
  return el;
}

const elements = new Map();
const requestedIds = new Set();
globalThis.window = {
  addEventListener() {},
};
globalThis.document = {
  documentElement: { style: { setProperty() {} } },
  createElement: () => makeStrip(),
  getElementById(id) {
    requestedIds.add(id);
    if (!elements.has(id)) elements.set(id, makeStrip());
    return elements.get(id);
  },
  querySelectorAll() {
    return [];
  }
};

import { initTabStrips } from '../../src/ui/browser-ui-tabs.js';

test('initTabStrips is a function', () => {
  strictEqual(typeof initTabStrips, 'function');
});

test('initTabStrips with valid strip IDs does not throw', () => {
  requestedIds.clear();
  initTabStrips(['tab-strip-code', 'tab-strip-inspector'], () => {});
  ok(true, 'initTabStrips did not throw');
});

test('initTabStrips returns activateTab', () => {
  const result = initTabStrips(['tab-strip-code'], () => {});
  ok(result);
  strictEqual(typeof result.activateTab, 'function');
});
