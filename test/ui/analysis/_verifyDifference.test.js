import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'node:assert';
import { explainDifference, expectedState } from '../../../src/ui/analysis/_verifyDifference.js';

const S = Math.SQRT1_2;
const st = (re, im) => ({ re: Float64Array.from(re), im: Float64Array.from(im ?? re.map(() => 0)) });

test('phase-only difference is named and highlights no rows', () => {
  const r = explainDifference(st([S, 0, 0, -S]), st([S, 0, 0, S]), 2);
  ok(r.text.includes('only the relative phases'), r.text);
  deepStrictEqual(r.rows, []);
});

test('a probability mismatch names the state and the rows that differ', () => {
  const r = explainDifference(st([1, 0, 0, 0]), st([S, 0, 0, S]), 2);
  ok(r.text.includes('|00⟩ has 100.0% here but 50.0% in the reference'), r.text);
  deepStrictEqual(r.rows, [0, 1]);
});

test('basis candidates expand to a one-hot expected state', () => {
  const e = expectedState({ basis: 2 }, 4);
  strictEqual(e.re[2], 1);
  strictEqual(e.re[0], 0);
  const given = st([1, 0]);
  strictEqual(expectedState({ state: given }, 2), given);
});
