import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ConditionBuilder, parseConditionFields } from '../../../src/ui/panel/ConditionBuilder.js';
import { fakeDoc } from '../../helpers/fakeDom.js';

test('parseConditionFields builds each condition kind', () => {
  deepStrictEqual(parseConditionFields({ kind: 'basisProb', basis: '|11⟩', op: '>', value: '0.5' }, 2).condition, { kind: 'basisProb', basis: 3, op: '>', value: 0.5 });
  deepStrictEqual(parseConditionFields({ kind: 'qubitP1', row: '1', op: '<', value: '0.2' }, 2).condition, { kind: 'qubitP1', row: 1, op: '<', value: 0.2 });
  deepStrictEqual(parseConditionFields({ kind: 'entanglement', row: '0', op: '>', value: '0.4' }, 2).condition, { kind: 'entanglement', row: 0, op: '>', value: 0.4, scale: 'sl' });
  ok(parseConditionFields({ kind: 'entanglement', row: '0', op: '>', value: '0.9' }, 2).error.includes('0.5'), 'S_L tops out at 0.5');
  deepStrictEqual(parseConditionFields({ kind: 'step', value: '3' }, 2).condition, { kind: 'step', step: 3 });
});

test('parseConditionFields explains invalid input', () => {
  const bad = (f, n = 2) => parseConditionFields({ op: '>', value: '0.5', basis: '11', row: '0', ...f }, n).error;
  ok(bad({ kind: 'basisProb', basis: '1' }).includes('2 binary digits'));
  ok(bad({ kind: 'basisProb', basis: '12' }).includes('binary'));
  ok(bad({ kind: 'qubitP1', row: '5' }).includes('between 0 and 1'));
  ok(bad({ kind: 'qubitP1', value: '2' }).includes('between 0 and 1'));
  ok(bad({ kind: 'qubitP1', value: '' }).includes('between 0 and 1'));
  ok(bad({ kind: 'step', value: '-1' }).includes('whole number'));
  ok(bad({ kind: 'basisProb', basis: '1' }, 1) === undefined);
});

function build(extra = {}) {
  const calls = [];
  const b = ConditionBuilder({ doc: fakeDoc(), getNumQubits: () => 2, onSubmit: (c) => calls.push(['submit', c]), onCancel: () => calls.push(['cancel']), ...extra });
  return { b, calls };
}

test('defaults to a basis probability form and submits the parsed condition', () => {
  const { b, calls } = build();
  strictEqual(b.kind.value, 'basisProb');
  strictEqual(b.basis.value, '11');
  b.apply.fire('click');
  deepStrictEqual(calls, [['submit', { kind: 'basisProb', basis: 3, op: '>', value: 0.5 }]]);
});

test('invalid input shows an error and does not submit; cancel notifies', () => {
  const { b, calls } = build();
  b.value.value = '7';
  b.apply.fire('click');
  deepStrictEqual(calls, []);
  ok(b.error.textContent.includes('between 0 and 1'));
  b.cancel.fire('click');
  deepStrictEqual(calls, [['cancel']]);
});

test('switching kind toggles the fields; reset loads a condition', () => {
  const { b } = build({ kinds: ['basisProb', 'qubitP1', 'entanglement', 'step'] });
  b.kind.value = 'qubitP1';
  b.kind.fire('change');
  strictEqual(b.basis.style.display, 'none');
  strictEqual(b.row.style.display, '');
  b.kind.value = 'step';
  b.kind.fire('change');
  strictEqual(b.op.style.display, 'none');
  strictEqual(b.value.value, '0');
  b.reset({ kind: 'qubitP1', row: 1, op: '<', value: 0.25 });
  strictEqual(b.kind.value, 'qubitP1');
  strictEqual(b.row.value, '1');
  strictEqual(b.op.value, '<');
  strictEqual(b.value.value, '0.25');
  deepStrictEqual(b.read(), { kind: 'qubitP1', row: 1, op: '<', value: 0.25 });
});

test('a blank or whitespace step field is rejected', () => {
  ok(parseConditionFields({ kind: 'step', value: '' }, 2).error);
  ok(parseConditionFields({ kind: 'step', value: '   ' }, 2).error);
});

test('inputs carry tooltips that follow the selected condition type', () => {
  const b = ConditionBuilder({ doc: fakeDoc(), getNumQubits: () => 3 });
  ok(/highest row first/.test(b.basis.title));
  ok(/0 is the top row/.test(b.row.title));
  ok(/0 to 1/.test(b.value.title));
  b.kind.value = 'entanglement';
  b.kind.handlers.change.forEach((h) => h());
  ok(/0\.5/.test(b.value.title));
  b.kind.value = 'step';
  b.kind.handlers.change.forEach((h) => h());
  ok(/Step number/.test(b.value.title));
  ok(b.apply.title.length > 5 && b.cancel.title.length > 5);
});
