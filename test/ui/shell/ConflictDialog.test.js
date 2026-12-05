import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ConflictDialog, resolverFromDialog } from '../../../src/ui/shell/ConflictDialog.js';
import { makeEl, textOf } from '../../helpers/fakeDom.js';

function env({ modal = true, confirm = () => true } = {}) {
  const body = makeEl('body');
  const doc = { body, activeElement: null, createElement: (tag) => {
    const el = makeEl(tag);
    if (tag === 'dialog' && modal) {
      el.open = false;
      el.showModal = () => { el.open = true; };
      el.close = () => { el.open = false; el.fire('close'); };
    }
    return el;
  } };
  const confirms = [];
  const win = { confirm: (m) => { confirms.push(m); return confirm(m); } };
  const dialog = ConflictDialog({ doc, win });
  const node = () => body.children[0];
  const button = (label) => node().all('button').find((b) => textOf(b).startsWith(label));
  return { doc, body, dialog, node, button, confirms };
}

const request = {
  title: 'Insert column', message: 'Column 3 is inside expanded A.', conflicts: ['Column 3 would fall inside expanded A.'],
  options: [{ id: 'here', label: 'Insert here', detail: 'stays blocked' }, { id: 'after', label: 'Insert after A', detail: 'column 5' }],
};

test('the dialog is created lazily, labelled, and shows title, message, conflicts and options', () => {
  const e = env();
  strictEqual(e.body.children.length, 0, 'nothing exists before the first ask');
  const pending = e.dialog.ask(request);
  strictEqual(e.body.children.length, 1);
  strictEqual(e.dialog.isOpen(), true);
  const text = textOf(e.node());
  for (const part of ['Insert column', 'Column 3 is inside expanded A.', 'would fall inside', 'Insert here', 'column 5']) ok(text.includes(part), part);
  strictEqual(e.node().attrs.role, 'dialog');
  strictEqual(e.node().attrs['aria-modal'], 'true');
  ok(e.node().attrs['aria-labelledby'].endsWith('-title'));
  strictEqual(e.button('Insert here').focused, true, 'focus starts on the first option');
  e.button('Cancel').fire('click');
  return pending;
});

test('clicking an option resolves its id and closes the dialog', async () => {
  const e = env();
  const pending = e.dialog.ask(request);
  e.button('Insert after').fire('click');
  deepStrictEqual(await pending, { option: 'after', picks: {} });
  strictEqual(e.dialog.isOpen(), false);
});

test('Cancel, Escape and an external close resolve null; the dialog is reused', async () => {
  const e = env();
  let p = e.dialog.ask(request);
  e.button('Cancel').fire('click');
  strictEqual(await p, null);
  p = e.dialog.ask(request);
  let prevented = false;
  for (const h of e.node().handlers.cancel) h({ preventDefault() { prevented = true; } });
  strictEqual(await p, null);
  strictEqual(prevented, true);
  p = e.dialog.ask(request);
  e.node().open = false;
  e.node().fire('close');
  strictEqual(await p, null);
  strictEqual(e.body.children.length, 1, 'one element is reused');
});

test('asking again while open cancels the earlier question; a late close event does not cancel the new one', async () => {
  const e = env();
  const first = e.dialog.ask(request);
  const second = e.dialog.ask({ ...request, title: 'Second' });
  strictEqual(await first, null);
  e.node().fire('close');
  strictEqual(e.dialog.isOpen(), true);
  ok(textOf(e.node()).includes('Second'));
  e.button('Insert here').fire('click');
  strictEqual((await second).option, 'here');
});

test('items mode returns the picks of every item', async () => {
  const e = env();
  const pending = e.dialog.ask({
    title: 'Resolve', message: 'Pick', conflicts: [], applyLabel: 'Go',
    items: [
      { id: 'a', text: 'Box A', conflicts: ['clashes'], choices: [{ id: 'keep', label: 'Keep' }, { id: 'drop', label: 'Drop' }], value: 'keep' },
      { id: 'b', text: 'Box B', choices: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }], value: 'x' },
    ],
  });
  const selects = e.node().all('select');
  strictEqual(selects.length, 2);
  strictEqual(selects[0].value, 'keep');
  ok(textOf(e.node()).includes('clashes'));
  selects[1].value = 'y';
  e.button('Go').fire('click');
  deepStrictEqual(await pending, { option: 'apply', picks: { a: 'keep', b: 'y' } });
});

test('without <dialog> support window.confirm decides: OK takes the first option, Cancel resolves null', async () => {
  const ok1 = env({ modal: false, confirm: () => true });
  deepStrictEqual(await ok1.dialog.ask(request), { option: 'here', picks: {} });
  ok(ok1.confirms[0].includes('Column 3 would fall inside'));
  strictEqual(ok1.body.children.length, 0, 'no element is attached');
  strictEqual(await env({ modal: false, confirm: () => false }).dialog.ask(request), null);
  const items = [{ id: 'a', text: 'A', choices: [{ id: 'k', label: 'Keep' }], value: 'k' }];
  deepStrictEqual(await ok1.dialog.ask({ title: 'T', message: 'M', conflicts: [], items }), { option: 'apply', picks: { a: 'k' } });
  strictEqual(await ok1.dialog.ask({ title: 'T', message: 'M', conflicts: [], options: [] }), null);
});

test('resolverFromDialog maps a plan to a question and the answer to an option id', async () => {
  const asked = [];
  const answers = [{ option: 'after', picks: {} }, null];
  const resolver = resolverFromDialog({ ask: (r) => { asked.push(r); return Promise.resolve(answers.shift()); } });
  const plan = { title: 'T', reason: 'R', conflicts: ['c'], options: [{ id: 'after', label: 'L', detail: 'D', circuit: {}, message: 'm' }] };
  strictEqual(await resolver(plan), 'after');
  strictEqual(await resolver(plan), null);
  deepStrictEqual(asked[0], { title: 'T', message: 'R', conflicts: ['c'], options: [{ id: 'after', label: 'L', detail: 'D' }] });
});
