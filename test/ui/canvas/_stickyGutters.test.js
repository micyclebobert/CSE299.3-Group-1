import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { viewportOf, stickyOffsets, shiftItem, isLabelItem, isReadoutItem } from '../../../src/ui/canvas/_stickyGutters.js';

const dims = { labelWidth: 64, readoutLeft: 1000, readoutWidth: 156 };

test('no viewport means no shift', () => {
  deepStrictEqual(stickyOffsets(null, dims), { labelDx: 0, readoutDx: 0 });
});

test('readouts keep their natural spot while they fit and pin to the right edge when scrolled away', () => {
  strictEqual(stickyOffsets({ left: 0, right: 1400 }, dims).readoutDx, 0);
  const pinned = stickyOffsets({ left: 0, right: 700 }, dims);
  strictEqual(pinned.readoutDx, 700 - 156 - 1000, 'gutter left edge = viewport right - width');
  const scrolled = stickyOffsets({ left: 300, right: 1000 }, dims);
  strictEqual(scrolled.labelDx, 300, 'labels follow the left edge');
  strictEqual(scrolled.readoutDx, 1000 - 156 - 1000);
});

test('a tiny viewport never lets the readouts slide under the labels', () => {
  const o = stickyOffsets({ left: 0, right: 100 }, dims);
  strictEqual(1000 + o.readoutDx, 64);
});

test('viewportOf reads the scroller; missing scroller gives null', () => {
  strictEqual(viewportOf({}), null);
  strictEqual(viewportOf({ parentElement: { clientWidth: 0, scrollLeft: 0 } }), null);
  deepStrictEqual(viewportOf({ offsetLeft: 8, parentElement: { clientWidth: 500, scrollLeft: 108 } }), { left: 100, right: 600 });
  deepStrictEqual(viewportOf({ parentElement: { clientWidth: 500, scrollLeft: 0 } }), { left: 0, right: 500 });
});

test('shiftItem moves x-type fields only and leaves the original untouched', () => {
  const g = { kind: 'readoutBloch', cx: 10, cy: 5, tipX: 12, y: 0.5, x: 3 };
  const moved = shiftItem(g, -4);
  deepStrictEqual(moved, { kind: 'readoutBloch', cx: 6, cy: 5, tipX: 8, y: 0.5, x: -1 });
  strictEqual(g.cx, 10);
  strictEqual(shiftItem(g, 0), g);
});

test('kind predicates', () => {
  strictEqual(isLabelItem({ kind: 'label' }), true);
  strictEqual(isLabelItem({ kind: 'inputLabel' }), true);
  strictEqual(isLabelItem({ kind: 'gate' }), false);
  strictEqual(isReadoutItem({ kind: 'readoutBar' }), true);
  strictEqual(isReadoutItem({ kind: 'rowLine' }), false);
});
