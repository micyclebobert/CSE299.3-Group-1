import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { detailsKind } from '../../../src/ui/details/detailsKind.js';
import { Selection } from '../../../src/editor/Selection.js';

test('a selected gate cell wins', () => {
  deepStrictEqual(detailsKind(Selection.ofCell(1, 2), { column: 1, row: 2 }), { kind: 'gate', column: 1, row: 2 });
});

test('one whole column or one whole row', () => {
  deepStrictEqual(detailsKind(Selection.ofColumns(3), null), { kind: 'column', column: 3 });
  deepStrictEqual(detailsKind(Selection.ofRows(1), null), { kind: 'row', row: 1 });
});

test('nothing, ranges and empty cells fall back to the summary', () => {
  strictEqual(detailsKind(Selection.empty(), null).kind, 'summary');
  strictEqual(detailsKind(null, null).kind, 'summary');
  const range = detailsKind(Selection.ofColumns(0, 2), null);
  strictEqual(range.kind, 'summary');
  strictEqual(range.note, '3 items selected');
  strictEqual(detailsKind(Selection.ofCell(0, 0), null).note, '1 item selected');
});
