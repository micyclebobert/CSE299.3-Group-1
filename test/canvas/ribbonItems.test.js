import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { ribbonItems, ribbonHeight, ribbonModes } from '../../src/canvas/ribbonItems.js';
import { darkTheme } from '../../src/ui/style/theme.js';

const id = (v) => v;
const base = { rows: 3, lg: 64, cw: 64, cg: 16, top: 100, txfX: id, txfY: id, txfW: id, theme: darkTheme };
const readouts = (p, z) => ({ p1: Float64Array.from([p, p, p]), bloch: Float64Array.from([0, 0, z, 0, 0, z, 0, 0, z]), entropy: new Float64Array(3) });

test('modes cycle off -> probabilities -> bloch', () => {
  deepStrictEqual([...ribbonModes], ['off', 'probabilities', 'bloch']);
});

test('height grows with rows and is 0 when off', () => {
  strictEqual(ribbonHeight('off', 3, 64), 0);
  ok(ribbonHeight('probabilities', 6, 64) > ribbonHeight('probabilities', 3, 64));
  ok(ribbonHeight('bloch', 12, 64) > ribbonHeight('bloch', 3, 64));
});

test('probabilities mode stacks one bar per qubit per column, widths follow P(1)', () => {
  const items = ribbonItems({ ...base, mode: 'probabilities', cells: [readouts(0.25, 1), null, readouts(1, -1)] });
  strictEqual(items.length, 6, 'a null cell draws nothing');
  const first = items.filter((i) => i.column === 0);
  deepStrictEqual(first.map((i) => i.frac), [0.25, 0.25, 0.25]);
  ok(first[1].y > first[0].y, 'rows stack top to bottom');
  strictEqual(first[0].x, 64);
  strictEqual(items.find((i) => i.column === 2).x, 64 + 2 * 80);
  ok(first[0].y >= base.top);
});

test('bloch mode draws one disc per qubit with the arrow tip on z', () => {
  const items = ribbonItems({ ...base, mode: 'bloch', cells: [readouts(0, 1)] });
  strictEqual(items.length, 3);
  for (const d of items) ok(d.tipY < d.cy, '+z points up');
  const down = ribbonItems({ ...base, mode: 'bloch', cells: [readouts(1, -1)] });
  for (const d of down) ok(d.tipY > d.cy, '-z points down');
});

test('nothing is drawn when off or without cells', () => {
  deepStrictEqual(ribbonItems({ ...base, mode: 'off', cells: [readouts(0, 1)] }), []);
  deepStrictEqual(ribbonItems({ ...base, mode: 'bloch', cells: null }), []);
});
