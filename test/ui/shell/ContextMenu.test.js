import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ContextMenu } from '../../../src/ui/shell/ContextMenu.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

function makeEl(tag) {
  const el = {
    tagName: tag, children: [], handlers: {}, attrs: {}, className: '', style: {}, focused: false, disabled: false,
    classList: { set: new Set(), add(c) { this.set.add(c); } },
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); c.parent = this; },
    addEventListener(t, h) { this.handlers[t] = h; },
    focus() { this.focused = true; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); },
  };
  Object.defineProperty(el, 'textContent', { get() { return this._t ?? ''; }, set(v) { this._t = v; if (v === '') this.children = []; } });
  return el;
}
const key = (k) => ({ key: k, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} });

function setup() {
  const reg = new CommandRegistry();
  const ran = [];
  reg.register({ id: 'a', title: 'Alpha', run: () => ran.push('a'), keybinding: 'Ctrl+K' });
  reg.register({ id: 'b', title: 'Beta', run: () => ran.push('b'), when: () => false });
  reg.register({ id: 'c', title: 'Gamma', menuLabel: 'G', run: () => ran.push('c') });
  const prev = makeEl('button');
  const doc = { body: makeEl('body'), createElement: makeEl, activeElement: prev, addEventListener() {}, removeEventListener() {} };
  const menu = new ContextMenu(reg, { doc });
  return { menu, doc, ran, prev, reg };
}
const items = [{ command: 'a' }, { command: 'b' }, { separator: true }, { command: 'c' }, { command: 'missing' }];

test('open renders titles, shortcuts and disabled state from the registry', () => {
  const { menu, doc } = setup();
  menu.open(items, 40, 50);
  strictEqual(menu.isOpen, true);
  const root = doc.body.children[0];
  strictEqual(root.attrs.role, 'menu');
  strictEqual(root.style.left, '40px');
  deepStrictEqual(menu.entries.map((e) => e.label ?? '--'), ['Alpha', 'Beta', '--', 'G']);
  const first = root.children[0];
  deepStrictEqual(first.children.map((c) => c.textContent), ['Alpha', 'Ctrl+K']);
  strictEqual(root.children[1].disabled, true);
  strictEqual(root.children[2].attrs.role, 'separator');
  strictEqual(first.focused, true);
});

test('arrows skip disabled entries and separators, Enter runs the command and closes', () => {
  const { menu, ran, doc } = setup();
  menu.open(items, 0, 0);
  strictEqual(menu.selectedIndex, 0);
  menu.handleKey(key('ArrowDown'));
  strictEqual(menu.selectedIndex, 3);
  menu.handleKey(key('ArrowDown'));
  strictEqual(menu.selectedIndex, 0, 'wraps');
  menu.handleKey(key('End'));
  strictEqual(menu.selectedIndex, 3);
  menu.handleKey(key('Home'));
  strictEqual(menu.selectedIndex, 0);
  menu.handleKey(key('ArrowUp'));
  menu.handleKey(key('Enter'));
  deepStrictEqual(ran, ['c']);
  strictEqual(menu.isOpen, false);
  strictEqual(doc.body.children.length, 0);
});

test('Escape closes and restores focus; clicking an item runs it', () => {
  const { menu, prev, ran, doc } = setup();
  menu.open(items, 0, 0);
  prev.focused = false;
  const esc = key('Escape');
  menu.handleKey(esc);
  ok(esc.defaultPrevented);
  strictEqual(menu.isOpen, false);
  strictEqual(prev.focused, true);
  menu.open(items, 0, 0);
  doc.body.children[0].children[0].handlers.click();
  deepStrictEqual(ran, ['a']);
});

test('submenus open with Enter or Right and return with Left', () => {
  const { menu, ran } = setup();
  menu.open([{ command: 'a' }, { label: 'More…', submenu: [{ command: 'c' }] }, { label: 'Empty', submenu: [] }], 0, 0);
  strictEqual(menu.entries[2].enabled, false);
  menu.handleKey(key('ArrowDown'));
  menu.handleKey(key('ArrowRight'));
  deepStrictEqual(menu.entries.map((e) => e.label), ['G']);
  menu.handleKey(key('ArrowLeft'));
  deepStrictEqual(menu.entries.map((e) => e.label), ['Alpha', 'More…', 'Empty']);
  menu.handleKey(key('ArrowDown'));
  menu.handleKey(key('Enter'));
  menu.handleKey(key('Enter'));
  deepStrictEqual(ran, ['c']);
});

test('an all-disabled menu has no selection and survives key presses', () => {
  const { menu } = setup();
  menu.open([{ command: 'b' }], 0, 0);
  strictEqual(menu.selectedIndex, -1);
  menu.handleKey(key('ArrowDown'));
  menu.handleKey(key('Enter'));
  strictEqual(menu.isOpen, true);
  menu.close();
  menu.close();
});

test('an all-disabled menu focuses its root so Escape closes it', () => {
  const { menu, doc, prev } = setup();
  menu.open([{ command: 'b' }], 0, 0);
  const root = doc.body.children[0];
  strictEqual(root.attrs.tabindex, '-1');
  strictEqual(root.focused, true);
  root.handlers.keydown(key('Escape'));
  strictEqual(menu.isOpen, false);
  strictEqual(prev.focused, true);
});
