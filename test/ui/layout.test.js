import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { initLayout } from '../../src/ui/layout.js';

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

  const { applyLayout } = initLayout({ app, panelModel, renderInspector });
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

  const { applyLayout } = initLayout({ app, panelModel, renderInspector });
  const appEl = document.getElementById('app');
  applyLayout();
  strictEqual(appEl.style.gridTemplateColumns.includes('200px'), true);
  strictEqual(appEl.style.gridTemplateRows.includes('150px'), true);
});
