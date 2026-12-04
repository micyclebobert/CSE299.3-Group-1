import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { WelcomeView } from '../../../src/ui/learn/WelcomeView.js';
import { fakeDoc, makeEl, byClass, textOf } from '../../helpers/fakeDom.js';

const mk = (id) => ({ id, title: `Ex ${id}`, description: 'd', tags: ['t'], numQubits: 2 });

function setup(extra = {}) {
  const calls = [];
  const prefs = { value: true };
  const root = makeEl('div');
  WelcomeView(root, {
    doc: fakeDoc(),
    examples: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(mk),
    recent: () => ['old', 'mid', 'new'],
    shortcuts: () => [{ category: 'Edit', items: [{ title: 'Undo', keys: 'Ctrl+Z' }] }],
    store: { showOnStartup: () => prefs.value, setShowOnStartup: (v) => { prefs.value = v; } },
    newCircuit: (n) => calls.push(['new', n]),
    openExample: (e) => calls.push(['example', e.id]),
    openRecent: (n) => calls.push(['recent', n]),
    ...extra,
  });
  return { root, calls, prefs };
}

test('a single qubit chooser creates circuits and ignores invalid input', () => {
  const { root, calls } = setup();
  strictEqual(byClass(root, 'welcome-qubit').length, 0);
  strictEqual(root.all('input').filter((i) => i.type === 'number').length, 1);
  const input = byClass(root, 'welcome-qubit-input')[0];
  input.value = '3';
  root.all('button').find((b) => b.textContent === 'Create').fire('click');
  input.value = 'abc';
  root.all('button').find((b) => b.textContent === 'Create').fire('click');
  deepStrictEqual(calls, [['new', 3]]);
});

test('shows the top six examples, recent circuits newest first, shortcuts from the registry', () => {
  const { root, calls } = setup();
  const cards = byClass(root, 'example-card');
  strictEqual(cards.length, 6);
  byClass(cards[2], 'example-open')[0].fire('click');
  const links = byClass(root, 'welcome-link');
  deepStrictEqual(links.map((l) => l.textContent), ['new', 'mid', 'old']);
  links[0].fire('click');
  deepStrictEqual(calls, [['example', 'c'], ['recent', 'new']]);
  ok(textOf(root).includes('Ctrl+Z'));
});

test('empty states and walkthrough links', () => {
  const empty = setup({ recent: () => [], examples: [] });
  ok(textOf(empty.root).includes('Circuits you save will be listed here.'));
  ok(textOf(empty.root).includes('Guided lessons will be listed here.'));
  strictEqual(byClass(empty.root, 'example-card').length, 0);
  const opened = [];
  const { root } = setup({ walkthroughs: () => [{ id: 'w1', title: 'Superposition', description: 'One qubit, two outcomes.' }], openWalkthrough: (id) => opened.push(id) });
  byClass(root, 'welcome-link').find((l) => l.textContent === 'Superposition').fire('click');
  deepStrictEqual(opened, ['w1']);
  ok(textOf(root).includes('One qubit, two outcomes.'));
  strictEqual(byClass(setup().root, 'example-tag').length, 0);
});

test('show-on-startup checkbox reflects and persists the preference', () => {
  const { root, prefs } = setup();
  const box = root.all('input').find((i) => i.type === 'checkbox');
  strictEqual(box.checked, true);
  box.checked = false;
  box.fire('change');
  strictEqual(prefs.value, false);
});
