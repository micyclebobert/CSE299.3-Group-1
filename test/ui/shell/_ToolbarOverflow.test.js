import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { toolbarOverflow } from '../../../src/ui/shell/_ToolbarOverflow.js';

const node = (props = {}) => ({ hidden: false, handlers: {}, attrs: {}, style: {}, children: [], classList: { contains: () => false }, addEventListener(t, fn) { this.handlers[t] = fn; }, setAttribute(k, v) { this.attrs[k] = v; }, ...props });

function build(clientWidth) {
  const button = (id) => node({ id, offsetWidth: 60 });
  const g1 = node({ children: [button('a'), button('b'), button('c')] });
  const g2 = node({ children: [button('d'), button('e')] });
  for (const g of [g1, g2]) g.children.forEach((b) => { b.parentElement = g; });
  const sep = node({ classList: { contains: (c) => c === 'toolbar-sep' } });
  g2.previousElementSibling = sep;
  const zoom = node({ getBoundingClientRect: () => ({ right: 600 }) });
  const toolbar = node({
    clientWidth,
    querySelectorAll: (sel) => (sel === '.toolbar-group > button' ? [...g1.children, ...g2.children] : [g1, g2]),
    querySelector: () => zoom,
    firstElementChild: node({ getBoundingClientRect: () => ({ left: 0 }) }),
    insertBefore(el) { this.more = el; },
  });
  const doc = { createElement: () => node({ offsetWidth: 70, getBoundingClientRect: () => ({ left: 10, bottom: 20 }) }), addEventListener() {} };
  const registry = { list: () => ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id: `cmd.${id}`, buttonId: id })) };
  const opened = [];
  const view = toolbarOverflow(toolbar, registry, { openMenu: (items, x, y) => opened.push({ items, x, y }), doc, win: { addEventListener() {} } });
  return { view, toolbar, g1, g2, sep, opened };
}

test('everything stays visible when the toolbar is wide enough', () => {
  const { view, g2 } = build(2000);
  deepStrictEqual(view.hiddenIds(), []);
  strictEqual(view.moreButton.hidden, true);
  strictEqual(g2.hidden, false);
});

test('overflowing items collapse from the end, empty groups and their separator hide, More appears', () => {
  const { view, g1, g2, sep } = build(500);
  deepStrictEqual(view.hiddenIds(), ['c', 'd', 'e']);
  strictEqual(view.moreButton.hidden, false);
  strictEqual(g1.hidden, false);
  strictEqual(g2.hidden, true);
  strictEqual(sep.hidden, true);
});

test('More opens the shared menu with the hidden items as registry commands, grouped by separators', () => {
  const { view, opened } = build(500);
  view.moreButton.handlers.click();
  strictEqual(opened.length, 1);
  deepStrictEqual(opened[0].items, [{ command: 'cmd.c' }, { separator: true }, { command: 'cmd.d' }, { command: 'cmd.e' }]);
  strictEqual(view.moreButton.attrs['aria-expanded'], 'true');
});

test('ArrowDown on the More button opens the menu (keyboard access)', () => {
  const { view, opened } = build(500);
  let prevented = false;
  view.moreButton.handlers.keydown({ key: 'ArrowDown', preventDefault() { prevented = true; } });
  ok(prevented);
  strictEqual(opened.length, 1);
});

test('update re-fits after the toolbar width changes', () => {
  const { view, toolbar } = build(500);
  toolbar.clientWidth = 2000;
  view.update();
  deepStrictEqual(view.hiddenIds(), []);
  strictEqual(view.moreButton.hidden, true);
});
