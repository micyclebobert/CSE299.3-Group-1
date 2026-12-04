import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { GlossaryTip } from '../../../src/ui/learn/GlossaryTip.js';
import { glossary, markTerm } from '../../../src/ui/learn/glossary.js';
import { makeEl } from '../../helpers/fakeDom.js';

function setup() {
  const handlers = {};
  const body = makeEl('body');
  const doc = { createElement: makeEl, body, addEventListener: (t, h) => { handlers[t] = h; } };
  const tip = new GlossaryTip(doc).attach();
  const term = markTerm(makeEl('span'), 'purity');
  term.closest = () => term;
  term.getBoundingClientRect = () => ({ left: 10, bottom: 20 });
  const plain = makeEl('span');
  plain.closest = () => null;
  return { tip, handlers, term, plain, body };
}

test('hover shows the definition under the term and leave hides it', () => {
  const { tip, handlers, term, body } = setup();
  const el = body.children[0];
  handlers.mouseover({ target: term });
  strictEqual(tip.shownKey, 'purity');
  strictEqual(el.style.display, 'block');
  strictEqual(el.children[1].textContent, glossary.purity.definition);
  strictEqual(el.style.top, '26px');
  handlers.mouseout({ target: term });
  strictEqual(el.style.display, 'none');
});

test('non-term targets are ignored; Escape and keyboard focus work', () => {
  const { tip, handlers, term, plain } = setup();
  handlers.mouseover({ target: plain });
  strictEqual(tip.shownKey, null);
  handlers.focusin({ target: term });
  ok(tip.shownKey);
  handlers.keydown({ key: 'Escape' });
  strictEqual(tip.shownKey, null);
});

test('attach tolerates a document without event support', () => {
  const doc = { createElement: makeEl, body: makeEl('body') };
  strictEqual(new GlossaryTip(doc).attach().shownKey, null);
});
