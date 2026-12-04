import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { layout } from '../../../src/ui/shell/layout.js';
import { PanelModel } from '../../../src/ui/shell/panels.js';

function makeElement() {
  const el = {
    style: {},
    classList: {
      add() {},
      remove() {},
      contains() { return false; },
      toggle() {},
    },
    getBoundingClientRect() {
      return { width: 680, height: 660 };
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return el;
}

test('initLayout returns applyLayout function', () => {
  const elements = new Map();
  globalThis.document = {
    documentElement: { style: { setProperty() {} } },
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    querySelectorAll: () => [],
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
  };

  let drawCount = 0;
  const app = { draw() { drawCount += 1; } };
  const panelModel = {
    getRegion: () => ({ visible: true, rect: { w: 200, h: 150 } }),
    applyLayoutRects: () => ({ leftW: 200, rightW: 200, bottomH: 150, mainW: 280, mainH: 510 }),
    resizeRegion: () => ({}),
  };
  let renderCount = 0;
  const renderInspector = () => { renderCount += 1; };

  const { applyLayout } = layout({ app, panelModel, renderInspector });
  strictEqual(typeof applyLayout, 'function');

  applyLayout();
  strictEqual(drawCount, 1);
  strictEqual(renderCount, 0); // applyLayout itself does not call renderInspector
});

test('applyLayout sets grid styles on app element', () => {
  const elements = new Map();
  globalThis.document = {
    documentElement: { style: { setProperty() {} } },
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    querySelectorAll: () => [],
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
  };

  const app = { draw() {} };
  const panelModel = {
    getRegion: () => ({ visible: true, rect: { w: 200, h: 150 } }),
    applyLayoutRects: () => ({ leftW: 200, rightW: 200, bottomH: 150, mainW: 280, mainH: 510 }),
    resizeRegion: () => ({}),
  };
  const renderInspector = () => {};

  const { applyLayout } = layout({ app, panelModel, renderInspector });
  const appEl = document.getElementById('app');
  applyLayout();
  strictEqual(appEl.style.gridTemplateColumns.includes('200px'), true);
  strictEqual(appEl.style.gridTemplateRows.includes('150px'), true);
});

test('splitter drags resize their region, capture the pointer once, and never throw on pointerup', () => {
  const elements = new Map();
  const windowListeners = new Map();
  const captured = [];
  const released = [];
  const makeHandle = () => {
    const handle = makeElement();
    const listeners = new Map();
    handle.addEventListener = (type, fn) => { listeners.set(type, fn); };
    handle.fire = (type, ev) => listeners.get(type)(ev);
    handle.setPointerCapture = (id) => { captured.push(id); };
    handle.hasPointerCapture = (id) => captured.includes(id);
    handle.releasePointerCapture = (id) => {
      if (id === undefined) throw new TypeError('releasePointerCapture requires a pointer id');
      released.push(id);
    };
    return handle;
  };
  globalThis.document = {
    documentElement: { style: { setProperty() {} } },
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, id.startsWith('resize-') ? makeHandle() : makeElement());
      return elements.get(id);
    },
    querySelectorAll: () => [],
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
  };
  const resizes = [];
  const panelModel = {
    getRegion: () => ({ visible: true, rect: { w: 200, h: 150 } }),
    applyLayoutRects: () => ({ leftW: 200, rightW: 200, bottomH: 150, mainW: 280, mainH: 510 }),
    resizeRegion: (id, size) => { resizes.push({ id, size }); },
  };
  layout({ app: { draw() {} }, panelModel, renderInspector() {} });
  const fire = (type, ev) => { for (const fn of windowListeners.get(type) ?? []) fn(ev); };

  // A click somewhere else with no drag must be harmless (this used to throw).
  fire('pointerup', { pointerId: 9 });

  elements.get('resize-left-main').fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 0 });
  fire('pointermove', { pointerId: 1, clientX: 140, clientY: 0 });
  fire('pointermove', { pointerId: 2, clientX: 400, clientY: 0 }); // another pointer is ignored
  fire('pointerup', { pointerId: 1 });
  deepStrictEqual(resizes, [{ id: 'left', size: { width: 240 } }]);
  deepStrictEqual(captured, [1]);
  deepStrictEqual(released, [1]);

  // Bottom splitter grows upward: dragging up by 30 adds 30 to the height.
  elements.get('resize-main-bottom').fire('pointerdown', { pointerId: 3, clientX: 0, clientY: 500 });
  fire('pointermove', { pointerId: 3, clientX: 0, clientY: 470 });
  deepStrictEqual(resizes[resizes.length - 1], { id: 'bottom', size: { height: 180 } });
  fire('pointerup', { pointerId: 3 });
});

test('applyLayout notifies onLayout so geometry can be autosaved', () => {
  const elements = new Map();
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} }, getBoundingClientRect() { return { width: 900, height: 600 }; }, addEventListener() {} });
  globalThis.document = {
    getElementById: (id) => { if (!elements.has(id)) elements.set(id, el()); return elements.get(id); },
    querySelectorAll: () => [],
  };
  globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  let calls = 0;
  const panelModel = new PanelModel({ viewport: { x: 0, y: 0, w: 1200, h: 800 } });
  const inst = layout({ app: { draw() {} }, panelModel, renderInspector() {}, onLayout: () => { calls += 1; } });
  inst.applyLayout();
  strictEqual(calls, 1);
});
