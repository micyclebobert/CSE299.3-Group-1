import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { glossary, glossaryEntry, markTerm, termSpan } from '../../../src/ui/learn/glossary.js';
import { fakeDoc, makeEl } from '../../helpers/fakeDom.js';

test('every required term has a name and a non-trivial definition', () => {
  for (const key of ['phase', 'amplitude', 'probability', 'superposition', 'entanglement', 'purity', 'linear-entropy', 'bloch-vector', 'bit-order', 'column']) {
    ok(glossaryEntry(key), key);
    ok(glossary[key].term.length > 0 && glossary[key].definition.length > 20, key);
  }
});

test('unknown keys and inherited properties are not terms', () => {
  strictEqual(glossaryEntry('nope'), null);
  strictEqual(glossaryEntry('toString'), null);
});

test('markTerm tags a node and leaves unknown keys alone', () => {
  const node = makeEl('span');
  node.className = 'x';
  markTerm(node, 'phase');
  strictEqual(node.className, 'x gloss');
  strictEqual(node.dataset.term, 'phase');
  strictEqual(node.attrs.tabindex, '0');
  const other = markTerm(makeEl('span'), 'bogus');
  strictEqual(other.className, '');
});

test('termSpan defaults its label to the term name', () => {
  strictEqual(termSpan(fakeDoc(), 'phase').textContent, 'Phase');
  strictEqual(termSpan(fakeDoc(), 'phase', 'angle').textContent, 'angle');
});

test('markTerm works on a node whose dataset is a read-only property (real DOM)', () => {
  const store = {};
  const node = { className: '', setAttribute() {} };
  Object.defineProperty(node, 'dataset', { get: () => store });
  markTerm(node, 'phase');
  strictEqual(store.term, 'phase');
});
