import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { cursorItems } from '../../src/canvas/cursorItems.js';
import { columnX, rowY } from '../../src/editor/_Layout.js';

const geom = { lg: 40, cw: 50, cg: 10, rh: 40, rg: 8, txfX: (x) => x, txfY: (y) => y, txfW: (w) => w, txfH: (h) => h, theme: { focus: 'f' } };

test('no cursor and no paste preview draw nothing', () => {
  deepStrictEqual(cursorItems({ ...geom, cursor: null, ghost: null, pastePreview: null }), []);
});

test('the cursor cell is outlined where the grid puts it, empty or not, and carries the armed ghost label', () => {
  const [item] = cursorItems({ ...geom, cursor: { column: 3, row: 2 }, ghost: 'H', pastePreview: null });
  strictEqual(item.kind, 'cursorCell');
  strictEqual(item.x, geom.lg + columnX(3, geom.cw, geom.cg));
  strictEqual(item.y, rowY(2, geom.rh, geom.rg));
  strictEqual(item.w, geom.cw);
  strictEqual(item.h, geom.rh);
  strictEqual(item.label, 'H');
});

test('the paste preview spans the clip footprint and the cursor stays drawn on top of it', () => {
  const items = cursorItems({ ...geom, cursor: { column: 1, row: 0 }, ghost: null, pastePreview: { column: 1, row: 0, columns: 2, rows: 2 } });
  deepStrictEqual(items.map((i) => i.kind), ['pastePreview', 'cursorCell']);
  strictEqual(items[0].w, 2 * geom.cw + geom.cg);
  strictEqual(items[0].h, 2 * geom.rh + geom.rg);
});
