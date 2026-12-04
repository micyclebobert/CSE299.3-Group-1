import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { selectionItems, rubberBandItem, highlightItems } from '../../src/canvas/selectionItems.js';
import { Renderer } from '../../src/canvas/Renderer.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { getActiveTheme } from '../../src/ui/style/theme.js';

const id = (v) => v;
const base = { lg: 64, cw: 64, cg: 16, rh: 40, rg: 8, hh: 24, gridWidth: 300, totalHeight: 88, txfX: id, txfY: (y) => y + 24, txfW: id, txfH: id, theme: { accent: '#0af' } };

test('null selection yields nothing', () => {
  deepStrictEqual(selectionItems({ ...base, selection: null }), []);
});

test('cells, rows and columns each produce one positioned item', () => {
  const items = selectionItems({ ...base, selection: { cells: [{ column: 1, row: 1 }], rows: [0], columns: [2] } });
  strictEqual(items.length, 3);
  const cell = items.find((i) => i.kind === 'selectionCell');
  deepStrictEqual([cell.x, cell.y, cell.w, cell.h], [64 + 80, 48 + 24, 64, 40]);
  const band = items.filter((i) => i.kind === 'selectionBand');
  deepStrictEqual([band[0].x, band[0].w, band[0].h], [0, 364, 40]);
  deepStrictEqual([band[1].x, band[1].y, band[1].h], [64 + 160, 0, 112]);
});

test('rubber band item normalises corners and is null without a rect', () => {
  strictEqual(rubberBandItem({ ...base, rect: null }), null);
  const item = rubberBandItem({ ...base, rect: { x0: 200, y0: 100, x1: 100, y1: 60 } });
  deepStrictEqual([item.x, item.w, item.h], [100, 100, 40]);
  strictEqual(item.y, 60);
});

test('Renderer draws selection items before gates and the rubber band last', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  const out = Renderer(circuit, getActiveTheme(), {
    headerHeight: 24, minColumns: 3,
    selection: { cells: [{ column: 0, row: 0 }], rows: [], columns: [] },
    rubberBand: { x0: 70, y0: 30, x1: 120, y1: 60 },
  });
  const kinds = out.gates.map((g) => g.kind);
  ok(kinds.includes('selectionCell'));
  strictEqual(kinds[kinds.length - 1], 'rubberBand');
});

test('highlightItems draws soft bands for result rows and columns', () => {
  const common = { lg: 10, cw: 40, cg: 4, rh: 30, rg: 4, hh: 20, gridWidth: 200, totalHeight: 100, txfX: id, txfY: id, txfW: id, txfH: id, theme: { entanglementGlow: '#0f0' } };
  deepStrictEqual(highlightItems({ ...common, highlights: null }), []);
  const items = highlightItems({ ...common, highlights: { rows: [1], columns: [2] } });
  strictEqual(items.length, 2);
  strictEqual(items.every((i) => i.kind === 'selectionBand' && i.color === '#0f0' && i.alpha < 0.3), true);
});

test('Renderer draws highlight bands only when highlights are given', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  const theme = getActiveTheme();
  const bands = (highlights) => Renderer(circuit, theme, { highlights }).gates.filter((g) => g.kind === 'selectionBand').length;
  strictEqual(bands(null), 0);
  strictEqual(bands({ rows: [0, 1], columns: [0] }), 3);
});
