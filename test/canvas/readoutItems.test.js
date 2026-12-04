import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { readoutItems } from '../../src/canvas/readoutItems.js';
import { Renderer } from '../../src/canvas/Renderer.js';
import { darkTheme } from '../../src/ui/style/theme.js';
import { gridGeometry } from '../../src/editor/gridGeometry.js';
import { Circuit } from '../../src/circuit/Circuit.js';

const id = (v) => v;
const base = { rows: 2, x0: 100, rh: 40, rg: 8, txfX: id, txfY: id, txfW: id, theme: darkTheme };
const readouts = { p1: Float64Array.from([0.25, 1.4]), bloch: Float64Array.from([1, 0.5, 0, 0, 0, -1]), entropy: Float64Array.from([0, 0.5]) };

test('three items per row, in row order, values clamped and mapped', () => {
  const items = readoutItems({ ...base, readouts });
  strictEqual(items.length, 6);
  const [bar, disc, badge] = items;
  strictEqual(bar.text, '25%');
  strictEqual(items[3].frac, 1);
  ok(Math.abs(disc.tipX - (disc.cx + disc.r)) < 1e-12);
  strictEqual(disc.tipY, disc.cy);
  strictEqual(items[4].tipY > items[4].cy, true);
  ok(badge.alpha < items[5].alpha);
  ok(badge.r < items[5].r);
});

test('Renderer reserves the gutter only when readouts are supplied', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  const without = Renderer(circuit, darkTheme, { minColumns: 3, readoutGutter: gridGeometry.readoutGutter });
  const withR = Renderer(circuit, darkTheme, { minColumns: 3, readoutGutter: gridGeometry.readoutGutter, readouts });
  strictEqual(withR.rects.totalWidth - without.rects.totalWidth, gridGeometry.readoutGutter);
  strictEqual(without.gates.some((g) => g.kind === 'readoutBar'), false);
  strictEqual(withR.gates.filter((g) => g.kind === 'readoutBloch').length, 2);
});

test('gridEndX is the left edge of the gutter', () => {
  strictEqual(gridGeometry.gridEndX(2), gridGeometry.labelGutter + 2 * gridGeometry.colPitch - gridGeometry.colGap);
});
