import { test } from 'node:test';
import { strictEqual, ok } from 'assert';

const storage = new Map();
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
    select() {},
    click() {},
    href: '',
    download: '',
  }),
  getElementById(id) {
    return {
      id,
      disabled: false,
      value: '',
      style: {},
      textContent: '',
      files: [],
      appendChild() {},
      addEventListener() {},
      select() {},
      click() {},
    };
  },
  querySelectorAll() {
    return [];
  },
  execCommand() {},
};
globalThis.location = { hash: '', origin: 'http://localhost/', pathname: '/' };
globalThis.localStorage = {
  getItem() {
    return storage.get('simqc-circuit-v1') || null;
  },
  setItem(k, v) {
    storage.set(k, v);
  },
  removeItem(k) {
    storage.delete(k);
  },
};
globalThis.Blob = class {
  constructor() {}
};
globalThis.URL = {
  createObjectURL() {
    return 'blob:url';
  },
  revokeObjectURL() {},
};
globalThis.FileReader = class {
  readAsText() {}
  onerror() {}
  onload() {}
};
globalThis.setTimeout = (fn) => {
  fn();
  return 0;
};

import { BrowserUIStorage } from '../../../src/ui/shell/BrowserUIStorage.js';

test('initStorageAndHash is a function', () => {
  strictEqual(typeof BrowserUIStorage, 'function');
});

test('initStorageAndHash with mock app does not throw and returns API object', () => {
  storage.clear();
  const app = {
    encodeURL() {
      return 'encoded';
    },
    serialize() {
      return '{}';
    },
    numQubits: 2,
    setStatus() {},
    deserialize() {
      return { ok: true };
    },
    draw() {},
    notify() {},
    decodeURL() {
      return { ok: true };
    },
    applyCircuit() {},
    reset() {},
    currentCircuit: {},
    getQubitLimitStatus() {
      return { allowed: true, maxQubits: 24 };
    },
  };
  const codeEl = { value: '' };
  const result = BrowserUIStorage(app, codeEl);
  ok(result);
  strictEqual(typeof result.saveToLocalStorage, 'function');
  strictEqual(typeof result.loadFromLocalStorage, 'function');
  strictEqual(typeof result.resetLocalStorage, 'function');
  strictEqual(typeof result.loadHashCircuit, 'function');
  strictEqual(typeof result.setShareUrl, 'function');
  strictEqual(typeof result.setExportCode, 'function');
});
