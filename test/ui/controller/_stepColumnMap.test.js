import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { makeStepColumnMap, stepToBoundary, resolveBoundary, columnToStep, appliedColumn, stepLabel } from '../../../src/ui/controller/_stepColumnMap.js';

// col 0 gate | col 1 empty | col 2 subcircuit box (3 steps) | col 3 gate  -> 4 columns, 5 steps
const map = makeStepColumnMap([0, 2, 2, 2, 3], 4);

test('boundaries: empty column adds no step, box steps stay inside their column', () => {
  deepStrictEqual(stepToBoundary(map, 0), { column: 0 });
  deepStrictEqual(stepToBoundary(map, 1), { column: 1 });
  deepStrictEqual(stepToBoundary(map, 2), { column: 2, insideColumn: { column: 2, innerStep: 1, innerSteps: 3 } });
  deepStrictEqual(stepToBoundary(map, 3), { column: 2, insideColumn: { column: 2, innerStep: 2, innerSteps: 3 } });
  deepStrictEqual(stepToBoundary(map, 4), { column: 3 });
  deepStrictEqual(stepToBoundary(map, 5), { column: 4 });
});

test('columnToStep inverts the boundary for every column count', () => {
  for (let count = 0; count <= map.columns; count += 1) {
    const step = columnToStep(map, count);
    const { column, insideColumn } = stepToBoundary(map, step);
    ok(!insideColumn, `count ${count} lands on a boundary`);
    ok(column <= count, `count ${count} -> column ${column}`);
    strictEqual(columnToStep(map, column), step);
  }
  strictEqual(columnToStep(map, 99), 5);
  strictEqual(columnToStep(map, -1), 0);
});

test('appliedColumn is the last fully applied column or -1', () => {
  deepStrictEqual([0, 1, 2, 3, 4, 5].map((s) => appliedColumn(map, s)), [-1, 0, 1, 1, 2, 3]);
});

test('labels agree with the boundary and carry (step k/N)', () => {
  strictEqual(stepLabel(map, 0), 'start (step 0/5)');
  strictEqual(stepLabel(map, 1), 'after column 1 (step 1/5)');
  strictEqual(stepLabel(map, 3), 'inside column 3 (step 3/5)');
  strictEqual(stepLabel(map, 5), 'after column 4 (step 5/5)');
  strictEqual(stepLabel(map, 3, { short: true }), 'in col 3 (2/3)');
  strictEqual(stepLabel(map, 1, { short: true }), 'after col 1');
  strictEqual(stepLabel(map, 0, { short: true }), 'start');
  strictEqual(stepLabel(map, 99), 'after column 4 (step 5/5)', 'clamped');
});

test('an empty map still labels the start', () => {
  const empty = makeStepColumnMap([], 0);
  strictEqual(stepLabel(empty, 0), 'start (step 0/0)');
  deepStrictEqual(stepToBoundary(empty, 3), { column: 0 });
});

test('an empty column mid-circuit shares its step with the previous column and round-trips', () => {
  const m = makeStepColumnMap([0, 2], 3); // column 1 empty
  strictEqual(columnToStep(m, 2), 1);
  strictEqual(columnToStep(m, 1), 1);
  deepStrictEqual(stepToBoundary(m, 1), { column: 1 });
  strictEqual(appliedColumn(m, 1), 0);
  strictEqual(stepLabel(m, 1, { short: true }), 'after col 1');
  strictEqual(stepLabel(m, 2, { short: true }), 'after col 3');
});

test('resolveBoundary honours a preferred column only when it maps to the same step', () => {
  strictEqual(columnToStep(map, 2), 1, 'empty column 2 shares step 1');
  deepStrictEqual(resolveBoundary(map, 1, 1), { column: 1 });
  deepStrictEqual(resolveBoundary(map, 1, 2), { column: 2 });
  deepStrictEqual(resolveBoundary(map, 1, 3), { column: 1 }, 'different step: default');
  deepStrictEqual(resolveBoundary(map, 1, undefined), { column: 1 });
  deepStrictEqual(resolveBoundary(map, 1, 99), { column: 1 });
  strictEqual(resolveBoundary(map, 3, 2).insideColumn.innerStep, 2, 'inside a box: default');
  strictEqual(appliedColumn(map, 1, 2), 1);
  strictEqual(stepLabel(map, 1, { preferred: 2 }), 'after column 2 (step 1/5)');
  strictEqual(stepLabel(map, 1, { preferred: 2, short: true }), 'after col 2');
});
