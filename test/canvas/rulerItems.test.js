import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { gridGeometry } from '../../src/editor/gridGeometry.js';
import { rulerItems, emptyHintItem } from '../../src/canvas/rulerItems.js';
import { darkTheme } from '../../src/ui/style/theme.js';

const id = (v) => v;
const base = { lg: 64, cw: 64, cg: 16, hh: 24, totalHeight: 88, txfX: id, txfY: (y) => y + 24, txfW: id, txfH: id, theme: darkTheme };

test('one 1-based label per column, active and breakpoint columns emphasised', () => {
  const items = rulerItems({ ...base, columns: 3, breakpoints: [1], currentColumn: 2 });
  const labels = items.filter((i) => i.kind === 'rulerLabel');
  deepStrictEqual(labels.map((l) => l.text), ['1', '2', '3']);
  deepStrictEqual(labels.map((l) => l.bold), [false, true, true]);
  strictEqual(labels[1].color, darkTheme.warning);
  strictEqual(labels[2].color, darkTheme.focus);
  strictEqual(items.filter((i) => i.kind === 'breakpointMarker').length, 1);
});

test('breakpoint dots live in the top strip above the numbers; hover adds a ghost dot', () => {
  const hh = gridGeometry.rulerHeight;
  const items = rulerItems({ ...base, txfY: id, hh, columns: 3, breakpoints: [1], currentColumn: 0, hoverColumn: 2 });
  const dots = items.filter((i) => i.kind === 'breakpointMarker');
  deepStrictEqual(dots.map((d) => [d.column, d.ghost]), [[1, false], [2, true]]);
  const stripBottom = -hh + gridGeometry.rulerStrip;
  for (const d of dots) ok(d.y >= -hh && d.y + d.h <= stripBottom, 'dot sits inside the top strip');
  for (const l of items.filter((i) => i.kind === 'rulerLabel')) ok(l.y > stripBottom && l.y < 0, 'number sits below the strip');
  strictEqual(items.filter((i) => i.kind === 'breakpointMarker' && i.column === 1).length, 1, 'a set breakpoint is not also ghosted');
});

test('no ruler without a header height or columns', () => {
  deepStrictEqual(rulerItems({ ...base, hh: 0, columns: 3, breakpoints: [] }), []);
  deepStrictEqual(rulerItems({ ...base, columns: 0, breakpoints: [] }), []);
});

test('hint is centred on the grid', () => {
  const item = emptyHintItem({ text: 'hi', lg: 64, gridWidth: 100, totalHeight: 40, txfX: id, txfY: id, theme: darkTheme });
  strictEqual(item.x, 114);
  strictEqual(item.y, 20);
  strictEqual(item.text, 'hi');
});
