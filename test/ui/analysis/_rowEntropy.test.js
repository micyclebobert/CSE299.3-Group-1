import { test } from 'node:test';
import { ok, strictEqual } from 'node:assert';
import { rowReduced, rowLinearEntropy } from '../../../src/ui/analysis/_rowEntropy.js';

const S = Math.SQRT1_2;
const near = (a, b) => Math.abs(a - b) < 1e-9;
const zeros = (n) => new Float64Array(n);

test('product states have S_L 0 and Bell rows have S_L 0.5', () => {
  ok(near(rowLinearEntropy(Float64Array.of(S, S, 0, 0), zeros(4), 2, 0), 0));
  ok(near(rowLinearEntropy(Float64Array.of(S, S, 0, 0), zeros(4), 2, 1), 0));
  for (const q of [0, 1]) ok(near(rowLinearEntropy(Float64Array.of(S, 0, 0, S), zeros(4), 2, q), 0.5));
});

test('rowReduced reports P(row = 1) and is phase aware', () => {
  const r = rowReduced(Float64Array.of(S, 0), Float64Array.of(0, S), 1, 0);
  ok(near(r.p1, 0.5));
  ok(near(r.sl, 0));
  strictEqual(rowReduced(Float64Array.of(0, 0, 1, 0), zeros(4), 2, 1).p1, 1);
});
