import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { WalkthroughView } from '../../../src/ui/learn/WalkthroughView.js';
import { Walkthrough } from '../../../src/ui/learn/Walkthrough.js';
import { fakeDoc, byClass, textOf, makeEl } from '../../helpers/fakeDom.js';

const walk = () => new Walkthrough({ id: 'v', title: 'Demo', summary: 'All done', steps: [
  { title: 'First', body: 'Do one', hint: 'try', target: '#a', check: () => false },
  { title: 'Second', body: 'Do two', check: () => false },
] });

function setup(rect = { left: 40, top: 60, width: 100, height: 20 }) {
  const calls = [];
  const view = new WalkthroughView(fakeDoc(), {
    resolveTarget: (t) => { calls.push(['resolve', t]); return rect; },
    onBack: () => calls.push('back'), onNext: () => calls.push('next'), onSkip: () => calls.push('skip'),
  });
  const parent = makeEl('body');
  view.mount(parent);
  return { view, calls, card: parent.children[1], ring: parent.children[0] };
}

test('shows step text, hint, progress dots and highlights the target', () => {
  const { view, card, ring, calls } = setup();
  strictEqual(card.style.display, 'none');
  view.show(walk());
  ok(textOf(card).includes('Step 1 of 2'));
  ok(textOf(card).includes('First'));
  ok(textOf(card).includes('try'));
  strictEqual(byClass(card, 'coach-dot').length, 2);
  strictEqual(ring.style.display, 'block');
  strictEqual(ring.style.left, '37px');
  deepStrictEqual(calls, [['resolve', '#a']]);
});

test('buttons call the handlers; Back is disabled on the first step', () => {
  const { view, card, calls } = setup();
  view.show(walk());
  const buttons = card.all('button');
  strictEqual(buttons[0].disabled, true);
  buttons[1].fire('click');
  buttons[2].fire('click');
  deepStrictEqual(calls.filter((c) => typeof c === 'string'), ['next', 'skip']);
});

test('a missing target hides the ring; a finished walkthrough shows the summary and Close', () => {
  const { view, card, ring } = setup(null);
  const w = walk();
  view.show(w);
  strictEqual(ring.style.display, 'none');
  w.next(); w.next();
  view.refresh();
  ok(textOf(card).includes('All done'));
  ok(textOf(card).includes('Complete'));
  ok(card.all('button').some((b) => b.textContent === 'Close'));
  view.close();
  strictEqual(view.visible, false);
  strictEqual(card.style.display, 'none');
});

test('refresh keeps the same buttons while the step is unchanged and rebuilds on a step change', () => {
  const { view, card } = setup();
  const w = walk();
  view.show(w);
  const before = card.all('button');
  view.refresh();
  view.refresh();
  const same = card.all('button');
  ok(same.length === before.length && same.every((b, i) => b === before[i]), 'buttons survive re-renders');
  w.next();
  view.refresh();
  ok(textOf(card).includes('Step 2 of 2'));
  ok(card.all('button')[0] !== before[0]);
});
