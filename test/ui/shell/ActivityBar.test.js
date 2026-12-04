import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { ActivityBar } from '../../../src/ui/shell/ActivityBar.js';
import { SidebarViews } from '../../../src/ui/sidebar/SidebarViews.js';

function node(extra = {}) {
  const classes = new Set();
  return {
    dataset: {}, attrs: {}, handlers: {}, children: [], hidden: false, textContent: '', ...extra,
    classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: (c) => classes.has(c) },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, fn) { this.handlers[t] = fn; },
    appendChild(c) { this.children.push(c); },
  };
}

function setup(onActiveClick) {
  const views = new SidebarViews();
  views.register({ id: 'a', title: 'Alpha', icon: 'A' }).register({ id: 'b', title: 'Beta', icon: 'B' });
  const els = { 'sidebar-view-a': node(), 'sidebar-view-b': node() };
  const doc = { getElementById: (id) => els[id], createElement: () => node() };
  const container = node();
  container.querySelectorAll = () => container.children;
  const titleEl = node();
  ActivityBar(container, views, { doc, titleEl, onActiveClick });
  return { views, els, container, titleEl };
}

test('renders one button per view and shows only the active view', () => {
  const { container, els, titleEl } = setup();
  deepStrictEqual(container.children.map((c) => c.dataset.view), ['a', 'b']);
  strictEqual(els['sidebar-view-a'].hidden, false);
  strictEqual(els['sidebar-view-b'].hidden, true);
  strictEqual(titleEl.textContent, 'Alpha');
});

test('clicking another icon switches view; clicking the active one calls onActiveClick', () => {
  const clicked = [];
  const { container, els, titleEl, views } = setup((id) => clicked.push(id));
  container.handlers.click({ target: { closest: () => container.children[1] } });
  strictEqual(views.activeId, 'b');
  strictEqual(els['sidebar-view-a'].hidden, true);
  strictEqual(els['sidebar-view-b'].hidden, false);
  strictEqual(titleEl.textContent, 'Beta');
  strictEqual(container.children[1].classList.contains('active'), true);
  container.handlers.click({ target: { closest: () => container.children[1] } });
  deepStrictEqual(clicked, ['b']);
});
