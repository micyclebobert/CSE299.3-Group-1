import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { canvasRegionRect } from '../../../src/ui/learn/canvasRegionRect.js';
import { gridGeometry as G } from '../../../src/editor/gridGeometry.js';

const base = { rect: { left: 100, top: 50 }, scale: 1, columns: 2, numQubits: 3 };

test('row regions follow the grid geometry and canvas offset', () => {
  const r = canvasRegionRect('row-1', base);
  strictEqual(r.left, 100);
  strictEqual(r.top, 50 + G.rulerHeight + G.rowPitch);
  strictEqual(r.height, G.rowHeight);
  strictEqual(canvasRegionRect('row-3', base), null);
  strictEqual(canvasRegionRect('nope', base), null);
});

test('scale multiplies every dimension and the ruler spans the header band', () => {
  const one = canvasRegionRect('ruler', base);
  const two = canvasRegionRect('ruler', { ...base, scale: 2 });
  strictEqual(two.width, one.width * 2);
  strictEqual(one.height, G.rulerHeight);
  strictEqual(two.left, 100 + G.labelGutter * 2);
});

test('readouts sit right of the grid, past the minimum column count', () => {
  const r = canvasRegionRect('readouts', base);
  strictEqual(r.width, G.readoutGutter);
  deepStrictEqual(r.left, 100 + G.gridEndX(G.minColumns) + G.colGap);
  strictEqual(canvasRegionRect('grid', base).height, 3 * G.rowPitch - G.rowGap);
});

test('column regions start at the column cell and span the ruler and grid', () => {
  const r = canvasRegionRect('column-1', base);
  strictEqual(r.left, 100 + G.labelGutter + G.colPitch);
  strictEqual(r.width, G.colPitch - G.colGap);
  strictEqual(r.height, G.rulerHeight + 3 * G.rowPitch - G.rowGap);
});
