import { test } from 'node:test';
import { strictEqual, ok } from 'assert';

function makeDiv() {
  const classes = new Set();
  const el = {
    id: '',
    style: {},
    appendChild() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 680, height: 660 };
    },
    addEventListener() {},
    removeEventListener() {},
    classList: {
      add() {},
      remove() {},
      contains() {
        return false;
      },
    },
  };
  return el;
}

const windowAdded = [];
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener(type, listener) {
    windowAdded.push(type);
  },
};
globalThis.document = {
  documentElement: { style: { setProperty() {} } },
  createElement: () => makeDiv(),
  getElementById() {
    return makeDiv();
  },
  querySelectorAll() {
    return [];
  }
};

const app = { draw() {} };
const canvas = {
  style: {},
  addEventListener() {},
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 680, height: 660 };
  },
};
const interaction = {
  phase: 'idle',
  pointer: { x: 0, y: 0 },
  ghostOffset: { x: 0, y: 0 },
  dropTarget: null,
  releasePointerCapture() {},
  capturePointer() {},
  drag() {},
  snap() {},
  setDropTargetConflict() {},
  cancel() {},
};

import { BrowserUICanvas } from '../../../src/ui/canvas/BrowserUICanvas.js';

test('initCanvasInteraction is a function', () => {
  strictEqual(typeof BrowserUICanvas, 'function');
});

test('initCanvasInteraction returns object with expected methods', () => {
  const result = BrowserUICanvas(app, canvas, interaction, () => {});
  ok(result);
  strictEqual(typeof result.updateDragFeedback, 'function');
  strictEqual(typeof result.applyZoomPan, 'function');
  strictEqual(typeof result.zoomAt, 'function');
  strictEqual(typeof result.getScale, 'function');
  strictEqual(typeof result.getPan, 'function');
});

test('initCanvasInteraction without canvas returns empty object', () => {
  const noCanvas = BrowserUICanvas(app, undefined, interaction, () => {});
  strictEqual(Object.keys(noCanvas).length, 0);
});

test('BrowserUICanvas exposes feedback hooks for the single pointer state machine', () => {
  const result = BrowserUICanvas(app, canvas, interaction);
  strictEqual(typeof result.pointerTo, 'function');
  strictEqual(typeof result.setDropVisible, 'function');
  strictEqual(typeof result.update, 'function');
  strictEqual(typeof result.disarm, 'function');
  result.pointerTo(NaN, 3);
  result.setDropVisible(false);
  result.update();
});
