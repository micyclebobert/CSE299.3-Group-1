import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { playheadItems, playheadLabel } from '../../src/canvas/playheadItems.js';
import { darkTheme } from '../../src/ui/style/theme.js';

const id = (v) => v;
const base = { columns: 4, lg: 64, cw: 64, cg: 16, hh: 36, totalHeight: 88, txfX: id, txfY: id, txfW: id, txfH: id, theme: darkTheme };

test('labels read start / after col k', () => {
  strictEqual(playheadLabel(0), 'start');
  strictEqual(playheadLabel(3), 'after col 3');
});

test('the line sits in the gap after column k and pending columns are shaded to the grid end', () => {
  const items = playheadItems({ ...base, boundary: 2 });
  const line = items.find((i) => i.kind === 'playheadLine');
  // Column 1 (0-based) ends at 64 + 2*80 - 16 = 208; column 2 starts at 224: the gap centre is 216.
  strictEqual(line.x1, 216);
  const shade = items.find((i) => i.kind === 'playheadShade');
  strictEqual(shade.x, 216);
  strictEqual(shade.x + shade.w, 64 + 4 * 80 - 16);
  strictEqual(items.find((i) => i.kind === 'playheadLabel').text, 'after col 2');
});

test('at the final step the line follows the last column and nothing is shaded', () => {
  const items = playheadItems({ ...base, boundary: 4 });
  deepStrictEqual(items.map((i) => i.kind), ['playheadLine', 'playheadLabel']);
  ok(items[0].x1 > 64 + 4 * 80 - 16 - 1, 'line is at or past the last column edge');
});

test('step 0 sits before column 1 and shades everything; invalid input emits nothing', () => {
  const items = playheadItems({ ...base, boundary: 0 });
  strictEqual(items.find((i) => i.kind === 'playheadLabel').text, 'start');
  strictEqual(items.find((i) => i.kind === 'playheadShade').w, 4 * 80 - 16 + 8);
  deepStrictEqual(playheadItems({ ...base, boundary: null }), []);
  deepStrictEqual(playheadItems({ ...base, boundary: -1 }), []);
});
