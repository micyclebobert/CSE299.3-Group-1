import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { exampleCard, matchesExample, withSize } from '../../../src/ui/learn/exampleCard.js';
import { fakeDoc, textOf, byClass } from '../../helpers/fakeDom.js';

const example = { id: 'bell', title: 'Bell pair', description: 'Entangles two qubits.', tags: ['basics', 'entanglement'], numQubits: 2 };
const sized = {
  id: 'grover', title: 'Grover search', description: 'Amplifies a marked state.', tags: ['search'], numQubits: 3, note: 'n3',
  sizes: [2, 3, 4].map((n) => ({ numQubits: n, title: `Grover (${n})`, note: `n${n}`, circuit: { numQubits: n } })),
};

test('card shows title, description, qubit count and tag chips; click opens', () => {
  const opened = [];
  const card = exampleCard(fakeDoc(), example, (e) => opened.push(e.id));
  const text = textOf(card);
  ok(text.includes('Bell pair') && text.includes('Entangles two qubits.') && text.includes('2 qubits'));
  strictEqual(byClass(card, 'example-tag').length, 2);
  byClass(card, 'example-open')[0].fire('click');
  strictEqual(opened[0], 'bell');
  ok(textOf(exampleCard(fakeDoc(), { ...example, numQubits: 1 }, () => {})).includes('1 qubit'));
});

test('a sized example shows an n selector and opens the chosen size', () => {
  const opened = [];
  const card = exampleCard(fakeDoc(), sized, (e) => opened.push(e));
  const select = byClass(card, 'example-size')[0];
  strictEqual(select.value, '3');
  byClass(card, 'example-open')[0].fire('click');
  strictEqual(opened[0].numQubits, 3);
  strictEqual(opened[0].note, 'n3');
  select.value = '4';
  select.fire('change');
  byClass(card, 'example-open')[0].fire('click');
  strictEqual(opened[1].numQubits, 4);
  strictEqual(opened[1].note, 'n4');
  strictEqual(opened[1].id, 'grover');
});

test('a fixed example shows no selector', () => {
  strictEqual(byClass(exampleCard(fakeDoc(), example, () => {}), 'example-size').length, 0);
});

test('withSize picks the matching variant and leaves unknown sizes alone', () => {
  strictEqual(withSize(sized, 2).note, 'n2');
  strictEqual(withSize(sized, 2).circuit.numQubits, 2);
  strictEqual(withSize(sized, 9), sized);
  strictEqual(withSize(example, 2), example);
  deepStrictEqual(sized.sizes.map((s) => s.numQubits), [2, 3, 4], 'catalog entry is not mutated');
});

test('filter matches title, description and tags, case-insensitively', () => {
  ok(matchesExample(example, ''));
  ok(matchesExample(example, 'BELL'));
  ok(matchesExample(example, 'entangles'));
  ok(matchesExample(example, 'basic'));
  ok(!matchesExample(example, 'grover'));
});
