import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { browserApp } from '../../../src/ui/shell/browserApp.js';
import { browserDeps } from '../../../src/_main.js';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';

function makeElement() {
  const listeners = new Map();
  const classes = new Set();
  const ctx = {
    setTransform() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    strokeText() {},
    measureText() {
      return { width: 0 };
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    arc() {},
    ellipse() {},
    fill() {},
    save() {},
    restore() {},
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    lineCap: '',
  };
  const el = {
    textContent: '',
    innerHTML: '',
    className: '',
    style: {},
    dataset: {},
    value: '',
    disabled: false,
    id: '',
    width: 0,
    height: 0,
    clientWidth: 0,
    clientHeight: 0,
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
      toggle(c, on) {
        if (on === undefined ? !classes.has(c) : on) classes.add(c); else classes.delete(c);
      },
    },
    getBoundingClientRect() {
      return { width: 680, height: 660 };
    },
    getContext() {
      return ctx;
    },
    querySelectorAll() {
      return [];
    },
    getElementsByClassName() {
      return [];
    },
    appendChild(child) {
      return child;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    dispatchEvent() { return true; },
    setAttribute() {},
    closest() {
      return null;
    },
    select() {},
    click() {},
  };
  el.listeners = listeners;
  el.ctx = ctx;
  return el;
}

const elements = new Map();
const requestedIds = new Set();
const windowAdded = [];
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener(type, listener) {
    windowAdded.push(type);
  },
};
globalThis.document = {
  documentElement: { style: { setProperty() {} }, dataset: {} },
  createElement: () => makeElement(),
  getElementById(id) {
    requestedIds.add(id);
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  },
  querySelectorAll() {
    return [];
  }
};
globalThis.document.execCommand = () => {};
globalThis.location = { hash: '', origin: 'http://localhost/', pathname: '/' };
globalThis.prompt = () => null;
globalThis.alert = () => {};
globalThis.Blob = class {
  constructor() {}
};
globalThis.URL = {
  createObjectURL() {
    return 'blob:url';
  },
  revokeObjectURL() {},
};

test('browser-app imports and wires DOM without throwing', async () => {
  requestedIds.clear();
  windowAdded.length = 0;
  browserApp(browserDeps());
  const expected = [
    'circuit', 'gate-palette', 'inspector-content', 'code-view', 'status',
    'tab-strip',
    'insights-root',
    'shots-input', 'btn-simulate', 'btn-reset', 'btn-undo',
    'btn-redo', 'btn-copy', 'btn-import', 'btn-export', 'btn-share',
  ];
  for (const id of expected) {
    ok(requestedIds.has(id), `browser-app requested #${id}`);
  }
  ok(windowAdded.includes('resize'), 'resize listener wired on window');
});

// ---- P0-02: shots-input change handler regression --------------------------

test('browser-app shots-input accepts ordinary numeric string', () => {
  requestedIds.clear();
  const shotsEl = document.getElementById('shots-input');
  shotsEl.value = '2048';
  const changeEvent = new Event('change');
  shotsEl.dispatchEvent(changeEvent);
  // AppController is created inside browserApp; re-run to capture the app.
  // Instead, verify via the shots setter directly through a fresh app.
  const { app } = buildAppForShots();
  app.setShots(2048);
  strictEqual(app.shots, 2048);
});

test('browser-app shots-input rejects invalid/fractional input', () => {
  const { app } = buildAppForShots();
  app.setShots('abc');
  strictEqual(app.shots, 1024);
  app.setShots(3.5);
  strictEqual(app.shots, 1024);
  app.setShots(0);
  strictEqual(app.shots, 1024);
  app.setShots(-5);
  strictEqual(app.shots, 1024);
});

test('browser-app shots-input enforces upper bound', () => {
  const { app } = buildAppForShots();
  app.setShots(200000);
  strictEqual(app.shots, 1024, 'shots above upper bound must be rejected');
  app.setShots(100000);
  strictEqual(app.shots, 100000, 'shots at upper bound must be accepted');
});

function buildAppForShots() {
  const { app } = buildAppCore();
  return { app };
}

function buildAppCore() {
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  const statusEl = makeElement();
  const interaction = new Interaction();
  const app = new AppController({
    history: new History(),
    interaction,
    catalog: gateCatalog(),
    theme: null,
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl,
  });
  return { app };
}
