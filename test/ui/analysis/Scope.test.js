import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Scope } from '../../../src/ui/analysis/Scope.js';
import { Selection } from '../../../src/editor/Selection.js';

const circuit = { numQubits: 3, columns: [1, 2, 3, 4, 5] };

test('empty selection covers all rows, no column range', () => {
  const s = Scope.fromSelection(Selection.empty(), circuit, 2);
  deepStrictEqual([...s.rows], [0, 1, 2]);
  strictEqual(s.columnRange, null);
  strictEqual(Scope.describe(s), 'whole circuit, after step 2');
});

test('rect selection gives rows and column range', () => {
  const s = Scope.fromSelection(Selection.ofRect(1, 0, 3, 1), circuit, 3);
  deepStrictEqual([...s.rows], [0, 1]);
  deepStrictEqual(s.columnRange, { from: 1, to: 3 });
  strictEqual(Scope.describe(s), 'rows q0–q1, columns 2–4, after step 3');
});

test('column-only selection keeps all rows; single row and column wording', () => {
  const s = Scope.fromSelection(Selection.ofColumns(2), circuit, 0);
  strictEqual(s.rows.length, 3);
  strictEqual(Scope.describe(s), 'rows q0–q2, column 3, at the initial state');
  strictEqual(Scope.describe(Scope.fromSelection(Selection.ofRows(1), circuit, 1)), 'row q1, after step 1');
});

test('non-contiguous rows are listed; step and out-of-range clamp', () => {
  const sel = new Selection({ rows: [0, 2, 9] });
  const s = Scope.fromSelection(sel, circuit, 99);
  strictEqual(Scope.describe(s), 'rows q0, q2, after step 5');
  strictEqual(Scope.fromSelection(null, circuit, -4).step, 0);
});

test('step clamps to the total step count, not the column count', () => {
  strictEqual(Scope.fromSelection(null, circuit, 9, 7).step, 7);
  strictEqual(Scope.fromSelection(null, circuit, 9).step, 5);
});
