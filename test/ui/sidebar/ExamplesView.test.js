import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { ExamplesView } from '../../../src/ui/sidebar/ExamplesView.js';
import { fakeDoc, makeEl, byClass } from '../../helpers/fakeDom.js';

const mk = (id, title, tags) => ({ id, title, description: `${title} text`, tags, numQubits: 2 });
const EXAMPLES = [mk('bell', 'Bell', ['entanglement']), mk('grover', 'Grover', ['search'])];

test('renders one card per example and opens on click', () => {
  const opened = [];
  const view = ExamplesView(makeEl('div'), EXAMPLES, { doc: fakeDoc(), onOpen: (e) => opened.push(e.id) });
  const cards = byClass(view.list, 'example-card');
  strictEqual(cards.length, 2);
  byClass(cards[1], 'example-open')[0].fire('click');
  deepStrictEqual(opened, ['grover']);
});

test('filter box narrows the gallery and reports an empty result', () => {
  const view = ExamplesView(makeEl('div'), EXAMPLES, { doc: fakeDoc(), onOpen() {} });
  view.search.value = 'search';
  view.search.fire('input');
  strictEqual(byClass(view.list, 'example-card').length, 1);
  view.search.value = 'zzz';
  view.search.fire('input');
  strictEqual(byClass(view.list, 'example-card').length, 0);
  strictEqual(byClass(view.list, 'examples-empty').length, 1);
});
