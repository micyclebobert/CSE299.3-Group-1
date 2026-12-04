import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { hitTest, bandCells } from '../../src/editor/hitTest.js';
import { gridGeometry as g } from '../../src/editor/gridGeometry.js';

const dims = { numQubits: 3, numColumns: 5 };

test('cell centres hit their own cell', () => {
  for (let column = 0; column < dims.numColumns; column++) {
    for (let row = 0; row < dims.numQubits; row++) {
      const p = g.cellCenter(column, row);
      deepStrictEqual(hitTest(p.x, p.y, dims), { region: 'cell', column, row });
    }
  }
});

test('ruler, row labels, corner and empty space are told apart', () => {
  const c2 = g.cellCenter(2, 0);
  deepStrictEqual(hitTest(c2.x, 5, dims), { region: 'ruler', zone: 'breakpoint', column: 2 });
  deepStrictEqual(hitTest(10, 5, dims), { region: 'corner' });
  deepStrictEqual(hitTest(10, g.cellCenter(0, 1).y, dims), { region: 'rowLabel', row: 1 });
  strictEqual(hitTest(10, g.cellCenter(0, 7).y, dims).region, 'empty');
  strictEqual(hitTest(g.cellCenter(9, 0).x, g.cellCenter(9, 0).y, dims).region, 'empty');
  strictEqual(hitTest(g.cellCenter(0, 0).x, g.cellCenter(0, 3).y, dims).region, 'empty');
});

test('bandCells covers intersected cells, clamps to dims, null outside', () => {
  const a = g.cellCenter(1, 0);
  const b = g.cellCenter(2, 1);
  deepStrictEqual(bandCells({ x0: a.x, y0: a.y, x1: b.x, y1: b.y }, dims), { column0: 1, column1: 2, row0: 0, row1: 1 });
  deepStrictEqual(bandCells({ x0: b.x, y0: b.y, x1: a.x, y1: a.y }, dims), { column0: 1, column1: 2, row0: 0, row1: 1 });
  deepStrictEqual(bandCells({ x0: 0, y0: 0, x1: 9999, y1: 9999 }, dims), { column0: 0, column1: 4, row0: 0, row1: 2 });
  strictEqual(bandCells({ x0: 0, y0: 0, x1: 10, y1: 10 }, dims), null);
  const gap = g.labelGutter + g.colWidth + 2;
  strictEqual(bandCells({ x0: gap, y0: a.y, x1: gap + 2, y1: a.y }, dims), null);
});
