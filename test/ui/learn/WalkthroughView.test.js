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
    onBack: () => calls.push('back'), onNext: () => calls.push('next'), onSkip: () => calls.push('skip'), onShow: () => calls.push('show'), onClose: () => calls.push('close'),
    resolveAvoid: () => [],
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

const named = (card, label) => card.all('button').find((b) => b.textContent === label);

test('Back is disabled on step one; Next is disabled until the check passed; Show me, Skip and Exit call their handlers', () => {
  const { view, card, calls } = setup();
  const w = new Walkthrough({ id: 'v', title: 'Demo', summary: 's', steps: [{ title: 'First', body: 'b', target: '#a', check: () => false, show: () => {} }, { title: 'Second', body: 'b', check: () => false }] });
  view.show(w);
  strictEqual(named(card, 'Back').disabled, true);
  strictEqual(named(card, 'Next').disabled, true);
  named(card, 'Show me').fire('click');
  named(card, 'Skip').fire('click');
  named(card, 'Exit').fire('click');
  w.notify({}); // still failing
  strictEqual(named(card, 'Next').disabled, true);
  deepStrictEqual(calls.filter((c) => typeof c === 'string'), ['show', 'skip', 'close']);
  const passing = new Walkthrough({ id: 'p', title: 'P', steps: [{ title: 'x', body: 'b', check: () => true }] });
  view.show(passing);
  passing.notify({});
  view.refresh();
  strictEqual(named(card, 'Next').disabled, false);
  named(card, 'Next').fire('click');
  ok(calls.includes('next'));
});

test('steps without a show action offer no Show me button; final steps say the playhead jumps', () => {
  const { view, card } = setup();
  view.show(new Walkthrough({ id: 'f', title: 'F', steps: [{ title: 'x', body: 'b', final: true, check: () => false }] }));
  strictEqual(named(card, 'Show me'), undefined);
  ok(textOf(card).includes('end of the circuit'));
});

test('the card is placed clear of the target and avoid rectangles', () => {
  const target = { left: 40, top: 60, width: 100, height: 20 };
  const bottom = { left: 0, top: 500, width: 1280, height: 300 };
  const calls = [];
  const view = new WalkthroughView({ createElement: makeEl, defaultView: { innerWidth: 1280, innerHeight: 800 } }, { resolveTarget: () => target, resolveAvoid: () => [bottom] });
  const parent = makeEl('body');
  view.mount(parent);
  view.show(walk());
  const card = parent.children[1];
  const left = parseFloat(card.style.left);
  const top = parseFloat(card.style.top);
  const hit = (r) => left < r.left + r.width && r.left < left + 300 && top < r.top + r.height && r.top < top + 220;
  ok(!hit(target) && !hit(bottom), `${left},${top}`);
  ok(calls.length === 0);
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
