import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { stateDiff, columnCardModel, percent, probabilityDelta } from '../../../src/ui/details/_columnCard.js';

const R = Math.SQRT1_2;
function state(re, im = re.map(() => 0)) {
  return { numQubits: () => Math.log2(re.length), size: () => re.length, getRe: (i) => re[i], getIm: (i) => im[i], probability: (i) => re[i] ** 2 + im[i] ** 2 };
}

test('percent trims trailing .0', () => {
  strictEqual(percent(0.5), '50%');
  strictEqual(percent(0.125), '12.5%');
  strictEqual(percent(0), '0%');
});

test('stateDiff lists only changed basis states, biggest change first', () => {
  const before = state([1, 0, 0, 0]);
  const after = state([R, 0, R, 0]);
  const diff = stateDiff(before, after);
  deepStrictEqual(diff.map((d) => d.label), ['|10⟩', '|00⟩']);
  strictEqual(diff[0].probBefore, 0);
  strictEqual(stateDiff(before, before).length, 0);
  strictEqual(stateDiff(null, after).length, 0);
});

test('stateDiff honours the top limit and orders by change magnitude', () => {
  const before = state([0, 0, 0, 0]);
  const after = state([0.1, 0.9, 0.5, 0]);
  deepStrictEqual(stateDiff(before, after, { top: 2 }).map((d) => d.index), [1, 2]);
});

test('column card words the gates and formats the diff', () => {
  const columnObj = { gates: [{ name: 'H', target: 0, controls: [] }] };
  const model = columnCardModel({ column: 2, columnObj, before: state([1, 0]), after: state([R, R]), gateInfo: { H: { fullName: 'Hadamard' } } });
  strictEqual(model.title, 'Column 3');
  deepStrictEqual(model.gates, ['Hadamard on row 0']);
  const zero = model.changes.find((c) => c.label === '|0⟩');
  strictEqual(zero.before, '1');
  strictEqual(zero.after, '1/√2');
  strictEqual(model.changes.find((c) => c.label === '|1⟩').probAfter, '50%');
  strictEqual(model.unchanged, false);
  const same = columnCardModel({ column: 0, columnObj, before: state([1, 0]), after: state([1, 0]), gateInfo: null });
  strictEqual(same.unchanged, true);
  const none = columnCardModel({ column: 0, columnObj: null, before: null, after: null });
  strictEqual(none.hasState, false);
  strictEqual(none.unchanged, false);
});

test('probabilityDelta signs the percentage-point change', () => {
  strictEqual(probabilityDelta(0, 0.5), '+50%');
  strictEqual(probabilityDelta(0.5, 0.375), '\u221212.5%');
  strictEqual(probabilityDelta(0.25, 0.25), '\u00b10%');
});
