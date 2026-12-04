import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { gridGeometry as g } from '../../src/editor/gridGeometry.js';
import { snapCell } from '../../src/editor/Interaction.js';
import { columnX, rowY } from '../../src/editor/_Layout.js';

test('snap parameters agree with the renderer layout for every cell centre', () => {
  for (let c = 0; c < 6; c += 1) {
    for (let r = 0; r < 6; r += 1) {
      const centre = g.cellCenter(c, r);
      strictEqual(centre.x, g.labelGutter + columnX(c, g.colWidth, g.colGap) + g.colWidth / 2);
      strictEqual(centre.y, g.rulerHeight + rowY(r, g.rowHeight, g.rowGap) + g.rowHeight / 2);
      const cell = snapCell(centre.x, centre.y, g.snap);
      deepStrictEqual([cell.column, cell.row], [c, r]);
    }
  }
});

test('the label gutter leaves a gap before column 0 and boxHeight spans rows plus gaps', () => {
  strictEqual(g.labelGutter > 48, true);
  strictEqual(g.boxHeight(1), g.rowHeight);
  strictEqual(g.boxHeight(3), 3 * g.rowHeight + 2 * g.rowGap);
});

test('the ruler sits above row 0 and snap rows start below it', () => {
  strictEqual(g.rulerHeight > 0, true);
  strictEqual(g.snap.rowOffset, g.rulerHeight + g.rowHeight / 2);
  strictEqual(g.cellCenter(0, 0).y - g.rowHeight / 2, g.rulerHeight);
});
