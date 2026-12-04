import { test } from 'node:test';
import { strictEqual } from 'assert';
import { trapFocus, focusableIn } from '../../../src/ui/shell/_focusTrap.js';

function root(buttons) {
  const handlers = {};
  return {
    handlers,
    addEventListener(t, fn) { handlers[t] = fn; },
    removeEventListener(t) { delete handlers[t]; },
    querySelectorAll: () => buttons,
    contains: (el) => buttons.includes(el),
  };
}
const key = (shiftKey) => ({ key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } });

test('Tab on the last element wraps to the first, Shift+Tab on the first wraps to the last', () => {
  const a = { focus() { doc.activeElement = a; } };
  const b = { focus() { doc.activeElement = b; } };
  const doc = { activeElement: b };
  const r = root([a, b]);
  trapFocus(r, { doc });
  const fwd = key(false);
  r.handlers.keydown(fwd);
  strictEqual(doc.activeElement, a);
  strictEqual(fwd.prevented, true);
  const back = key(true);
  r.handlers.keydown(back);
  strictEqual(doc.activeElement, b);
});

test('Tab in the middle is left to the browser; focus outside is pulled back in; release detaches', () => {
  const a = { focus() { doc.activeElement = a; } };
  const b = { focus() { doc.activeElement = b; } };
  const c = { focus() { doc.activeElement = c; } };
  const outside = {};
  const doc = { activeElement: b };
  const r = root([a, b, c]);
  const release = trapFocus(r, { doc });
  const mid = key(false);
  r.handlers.keydown(mid);
  strictEqual(mid.prevented, false);
  doc.activeElement = outside;
  r.handlers.keydown(key(false));
  strictEqual(doc.activeElement, a);
  r.handlers.keydown({ key: 'Escape' });
  release();
  strictEqual(r.handlers.keydown, undefined);
});

test('focusableIn skips hidden elements and tolerates a missing root', () => {
  strictEqual(focusableIn(null).length, 0);
  strictEqual(focusableIn(root([{ hidden: true }, { hidden: false }])).length, 1);
});
