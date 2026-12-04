import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { PaletteDrag, DRAG_THRESHOLD } from '../../../src/ui/sidebar/PaletteDrag.js';

function emitter() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    fire(type, ev) { for (const fn of listeners.get(type) ?? []) fn(ev); },
  };
}

function setup() {
  const paletteEl = emitter();
  const doc = emitter();
  const calls = [];
  const app = {
    findEntry: (name) => (name === 'H' ? { name } : null),
    setSelectedEntry: (e) => calls.push(['select', e.name]),
    setArmSticky: (s) => calls.push(['sticky', s]),
  };
  const placement = {
    beginPaletteDrag: (e) => calls.push(['begin', e.name]),
    movePaletteDrag: () => calls.push(['move']),
    endPaletteDrag: () => calls.push(['end']),
    cancel: () => calls.push(['cancel']),
  };
  PaletteDrag(paletteEl, app, placement, { doc, onArm: () => calls.push(['arm']) });
  const btn = { dataset: { name: 'H' } };
  const down = (extra = {}) => paletteEl.fire('pointerdown', { button: 0, clientX: 10, clientY: 10, target: { closest: () => btn }, ...extra });
  return { paletteEl, doc, calls, down };
}

test('a press that stays under the threshold is a plain click: no drag starts', () => {
  const { doc, calls, down } = setup();
  down();
  doc.fire('pointermove', { clientX: 10 + DRAG_THRESHOLD - 2, clientY: 10 });
  doc.fire('pointerup', { clientX: 10, clientY: 10 });
  deepStrictEqual(calls, []);
});

test('moving past the threshold arms, drags and drops; the trailing click is swallowed', () => {
  const { paletteEl, doc, calls, down } = setup();
  down({ shiftKey: true });
  doc.fire('pointermove', { clientX: 40, clientY: 10 });
  doc.fire('pointermove', { clientX: 60, clientY: 10 });
  doc.fire('pointerup', { clientX: 60, clientY: 10 });
  deepStrictEqual(calls.map((c) => c[0]), ['select', 'sticky', 'begin', 'arm', 'move', 'move', 'end', 'arm']);
  strictEqual(calls[1][1], true);
  let stopped = 0;
  paletteEl.fire('click', { stopImmediatePropagation() { stopped += 1; }, stopPropagation() {} });
  strictEqual(stopped, 1);
  paletteEl.fire('click', { stopImmediatePropagation() { stopped += 1; }, stopPropagation() {} });
  strictEqual(stopped, 1);
});

test('a press that is not on a known palette button never drags', () => {
  const { paletteEl, doc, calls } = setup();
  paletteEl.fire('pointerdown', { button: 0, clientX: 0, clientY: 0, target: { closest: () => ({ dataset: { name: 'nope' } }) } });
  doc.fire('pointermove', { clientX: 100, clientY: 100 });
  deepStrictEqual(calls, []);
});

test('a drag ending outside the palette does not swallow the next palette click', () => {
  const { paletteEl, doc, down } = setup();
  down();
  doc.fire('pointermove', { clientX: 60, clientY: 10 });
  doc.fire('pointerup', { clientX: 60, clientY: 10 });
  down();
  let stopped = 0;
  paletteEl.fire('click', { stopImmediatePropagation() { stopped += 1; }, stopPropagation() {} });
  strictEqual(stopped, 0);
});
