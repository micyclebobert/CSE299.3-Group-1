import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ResultCard } from '../../../src/ui/panel/ResultCard.js';
import { Result } from '../../../src/ui/analysis/Result.js';
import { fakeDoc, byClass, textOf } from '../../helpers/fakeDom.js';

const doc = fakeDoc();
const result = (o = {}) => Result.normalize({ id: 'x', title: 'Explain', scopeText: 'row q0', summary: 'Sum.', ...o });

function card(r, handlers = {}) {
  const calls = [];
  const c = ResultCard(r, { doc, onDismiss: () => calls.push('dismiss'), onRerun: () => calls.push('rerun'), onCopy: () => calls.push('copy'), onHover: (h) => calls.push(['hover', h]), ...handlers });
  return { c, calls };
}

test('header shows title, scope chip, Local/AI badge and the summary', () => {
  const { c } = card(result());
  strictEqual(byClass(c.el, 'result-title')[0].textContent, 'Explain');
  strictEqual(byClass(c.el, 'result-scope')[0].textContent, 'row q0');
  strictEqual(byClass(c.el, 'result-source')[0].textContent, 'Local');
  strictEqual(byClass(c.el, 'result-summary')[0].textContent, 'Sum.');
  const ai = card(result({ source: 'ai' })).c;
  strictEqual(byClass(ai.el, 'result-source')[0].textContent, 'AI');
  ok(ai.el.className.includes('result-from-ai'));
});

test('copy, re-run and dismiss buttons call their handlers', () => {
  const { c, calls } = card(result());
  const labels = c.el.children[0].children.filter((b) => b.tagName === 'button');
  deepStrictEqual(labels.map((b) => b.attrs['aria-label']), ['Copy result', 'Run again', 'Dismiss']);
  ok(labels.every((b) => b.title.length > 20 && b.title !== b.attrs['aria-label']));
  ok(/again/.test(labels[1].title));
  for (const b of labels) b.fire('click');
  deepStrictEqual(calls, ['copy', 'rerun', 'dismiss']);
});

test('renders text, list and table sections; collapsed ones become details', () => {
  const { c } = card(result({ sections: [
    { heading: 'T', text: 'hello' }, { heading: 'L', items: ['a', 'b'] }, { heading: 'Tb', table: { columns: ['c'], rows: [['1']] } }, { heading: 'P', text: 'prompt', collapsed: true },
  ] }));
  const sections = byClass(c.el, 'result-section');
  deepStrictEqual(sections.map((s) => s.tagName), ['div', 'div', 'div', 'details']);
  ok(textOf(c.el).includes('hello'));
  strictEqual(byClass(c.el, 'result-list')[0].children.length, 2);
  strictEqual(sections[3].children[0].tagName, 'summary');
});

test('AI text goes through the markdown renderer, local text stays plain', () => {
  const ai = card(result({ source: 'ai', sections: [{ heading: 'E', text: '**bold** <b>x</b>' }] })).c;
  const html = byClass(ai.el, 'result-text')[0].innerHTML;
  ok(html.includes('<strong>bold</strong>'));
  ok(!html.includes('<b>x</b>'), 'raw markup is escaped');
  const local = card(result({ sections: [{ heading: 'E', text: '<b>x</b>' }] })).c;
  strictEqual(byClass(local.el, 'result-text')[0].textContent, '<b>x</b>');
});

test('actions run with a dismiss helper', () => {
  let ran = null;
  const { c, calls } = card(result({ actions: [{ label: 'Go to step', run: (h) => { ran = h; h.dismiss(); } }] }));
  const btn = byClass(c.el, 'result-action')[0];
  strictEqual(btn.textContent, 'Go to step');
  btn.fire('click');
  ok(ran);
  deepStrictEqual(calls, ['dismiss']);
});

test('hover reports highlights; none for results without any', () => {
  const r = result({ highlights: { rows: [1], columns: [2] } });
  const { c, calls } = card(r);
  c.el.fire('mouseenter');
  c.el.fire('mouseleave');
  deepStrictEqual(calls, [['hover', { rows: [1], columns: [2] }], ['hover', null]]);
  const plain = card(result());
  plain.c.el.fire('focusin');
  deepStrictEqual(plain.calls, [['hover', null]]);
});

test('update re-renders with pending and error states', () => {
  const { c } = card(Result.pending('x', 'Explain'));
  strictEqual(byClass(c.el, 'result-status')[0].textContent, 'Running…');
  c.update(Result.error('x', 'Explain', 'boom'));
  strictEqual(byClass(c.el, 'result-status')[0].textContent, 'Failed');
  ok(c.el.className.includes('result-error'));
  strictEqual(c.result.summary, 'boom');
});

test('action buttons show their optional title; chips and status explain themselves', () => {
  const { c } = card(result({ actions: [{ label: 'Go', title: 'Jump there', run() {} }, { label: 'Plain', run() {} }] }));
  const [go, plain] = byClass(c.el, 'result-action');
  strictEqual(go.title, 'Jump there');
  ok(!plain.title);
  ok(byClass(c.el, 'result-scope')[0].title.length > 10);
  ok(/Computed/.test(byClass(c.el, 'result-source')[0].title));
  c.update(result({ source: 'ai', status: 'pending' }));
  ok(/AI/.test(byClass(c.el, 'result-source')[0].title));
  ok(byClass(c.el, 'result-status')[0].title.length > 5);
});
