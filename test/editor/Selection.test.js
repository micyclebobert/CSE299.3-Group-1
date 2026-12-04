import { test } from 'node:test';
import { deepStrictEqual, strictEqual, ok } from 'assert';
import { Selection } from '../../src/editor/Selection.js';

const dims = { numQubits: 3, numColumns: 4 };

test('empty selection contains nothing and has no bounds', () => {
  const s = Selection.empty();
  ok(s.isEmpty());
  strictEqual(s.contains(0, 0), false);
  strictEqual(s.bounds(dims), null);
});

test('cell, rect, row and column selections answer contains', () => {
  ok(Selection.ofCell(1, 2).contains(1, 2));
  strictEqual(Selection.ofCell(1, 2).contains(2, 1), false);
  const rect = Selection.ofRect(2, 1, 0, 0);
  strictEqual(rect.cells.length, 6);
  ok(rect.contains(1, 1));
  ok(Selection.ofRows(1).contains(3, 1));
  strictEqual(Selection.ofRows(1).contains(3, 0), false);
  ok(Selection.ofColumns(1, 2).contains(2, 2));
  strictEqual(Selection.ofColumns(1, 2).contains(3, 2), false);
});

test('bounds resolve whole rows and columns against dims', () => {
  deepStrictEqual(Selection.ofRows(1).bounds(dims), { column0: 0, column1: 3, row0: 1, row1: 1 });
  deepStrictEqual(Selection.ofColumns(2, 3).bounds(dims), { column0: 2, column1: 3, row0: 0, row1: 2 });
  deepStrictEqual(Selection.ofRect(1, 0, 2, 1).bounds(dims), { column0: 1, column1: 2, row0: 0, row1: 1 });
});

test('resolve clips to dims and sorts', () => {
  const cells = Selection.ofCell(9, 9).union(Selection.ofCell(1, 0)).resolve(dims);
  deepStrictEqual(cells, [{ column: 1, row: 0 }]);
});

test('union is immutable and merges all three parts', () => {
  const a = Selection.ofCell(0, 0);
  const b = Selection.ofRows(2).union(Selection.ofColumns(1));
  const u = a.union(b);
  strictEqual(a.cells.length, 1);
  deepStrictEqual(u.rows, [2]);
  deepStrictEqual(u.columns, [1]);
  ok(u.contains(0, 0) && u.contains(3, 2) && u.contains(1, 0));
  strictEqual(u.isSingleCell(), false);
  ok(a.isSingleCell());
});

test('toView returns plain data and invalid cells are dropped', () => {
  const s = new Selection({ cells: [{ column: -1, row: 0 }, { column: 1, row: 1 }] });
  deepStrictEqual(s.toView(), { cells: [{ column: 1, row: 1 }], rows: [], columns: [] });
});

test('row and column spans work without any circuit columns', () => {
  strictEqual(Selection.empty().rowSpan(), null);
  strictEqual(Selection.empty().columnSpan(), null);
  deepStrictEqual(Selection.ofRows(1, 2).rowSpan(), { row0: 1, row1: 2 });
  strictEqual(Selection.ofRows(1, 2).columnSpan(), null);
  deepStrictEqual(Selection.ofColumns(3).columnSpan(), { column0: 3, column1: 3 });
  const mixed = Selection.ofCell(5, 0).union(Selection.ofRows(2)).union(Selection.ofColumns(1));
  deepStrictEqual(mixed.rowSpan(), { row0: 0, row1: 2 });
  deepStrictEqual(mixed.columnSpan(), { column0: 1, column1: 5 });
});
