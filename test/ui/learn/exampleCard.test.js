import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { exampleCard, matchesExample } from '../../../src/ui/learn/exampleCard.js';
import { fakeDoc, textOf, byClass } from '../../helpers/fakeDom.js';

const example = { id: 'bell', title: 'Bell pair', description: 'Entangles two qubits.', tags: ['basics', 'entanglement'], numQubits: 2 };

test('card shows title, description, qubit count and tag chips; click opens', () => {
  const opened = [];
  const card = exampleCard(fakeDoc(), example, (e) => opened.push(e.id));
  const text = textOf(card);
  ok(text.includes('Bell pair') && text.includes('Entangles two qubits.') && text.includes('2 qubits'));
  strictEqual(byClass(card, 'example-tag').length, 2);
  card.fire('click');
  strictEqual(opened[0], 'bell');
  ok(textOf(exampleCard(fakeDoc(), { ...example, numQubits: 1 }, () => {})).includes('1 qubit'));
});

test('filter matches title, description and tags, case-insensitively', () => {
  ok(matchesExample(example, ''));
  ok(matchesExample(example, 'BELL'));
  ok(matchesExample(example, 'entangles'));
  ok(matchesExample(example, 'basic'));
  ok(!matchesExample(example, 'grover'));
});
