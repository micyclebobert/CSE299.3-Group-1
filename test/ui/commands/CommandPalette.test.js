import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { CommandPalette } from '../../../src/ui/commands/CommandPalette.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

function makeEl(tag) {
  const el = {
    tagName: tag, children: [], handlers: {}, attrs: {}, className: '', textContent: '', focused: false,
    classList: { set: new Set(), add(c) { this.set.add(c); } },
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); c.parent = this; },
    addEventListener(t, h) { this.handlers[t] = h; },
    focus() { this.focused = true; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); },
  };
  Object.defineProperty(el, 'textContent', {
    get() { return this._t ?? ''; },
    set(v) { this._t = v; if (v === '') this.children = []; },
  });
  return el;
}
const makeDoc = () => ({ body: makeEl('body'), createElement: makeEl });
const keyEv = (key) => ({ key, stopped: false, stopPropagation() { this.stopped = true; }, preventDefault() {} });

function setup() {
  const reg = new CommandRegistry();
  const ran = [];
  reg.register({ id: 'sim', title: 'Simulate', category: 'Circuit', keybinding: 'Ctrl+Enter', run: () => ran.push('sim') });
  reg.register({ id: 'zoom', title: 'Zoom In', category: 'View', run: () => ran.push('zoom') });
  reg.register({ id: 'off', title: 'Disabled Thing', category: 'View', when: () => false, run: () => ran.push('off') });
  const doc = makeDoc();
  return { palette: new CommandPalette(reg, () => ({}), doc), doc, ran };
}

test('open lists commands with title, category and shortcut; close removes overlay', () => {
  const { palette, doc } = setup();
  palette.open();
  strictEqual(palette.isOpen, true);
  strictEqual(doc.body.children.length, 1);
  const list = doc.body.children[0].children[0].children[1];
  strictEqual(list.children.length, 3);
  const first = list.children[0];
  deepStrictEqual(first.children.map((c) => c.textContent), ['Simulate', 'Circuit', 'Ctrl+Enter']);
  palette.close();
  strictEqual(palette.isOpen, false);
  strictEqual(doc.body.children.length, 0);
});

test('typing filters, arrows wrap, Enter runs and closes, keys stop propagation', () => {
  const { palette, ran } = setup();
  palette.open();
  palette.setQuery('zoom');
  deepStrictEqual(palette.results.map((c) => c.id), ['zoom']);
  palette.setQuery('');
  const down = keyEv('ArrowDown');
  palette.handleKey(down);
  strictEqual(down.stopped, true);
  strictEqual(palette.selectedIndex, 1);
  palette.handleKey(keyEv('ArrowUp'));
  palette.handleKey(keyEv('ArrowUp'));
  strictEqual(palette.selectedIndex, 2);
  palette.handleKey(keyEv('ArrowDown'));
  strictEqual(palette.selectedIndex, 0);
  palette.handleKey(keyEv('Enter'));
  deepStrictEqual(ran, ['sim']);
  strictEqual(palette.isOpen, false);
});

test('disabled commands do not run and Escape closes', () => {
  const { palette, ran } = setup();
  palette.open();
  palette.setQuery('disabled');
  strictEqual(palette.activate(), false);
  deepStrictEqual(ran, []);
  strictEqual(palette.isOpen, true);
  palette.handleKey(keyEv('Escape'));
  strictEqual(palette.isOpen, false);
  palette.toggle();
  strictEqual(palette.isOpen, true);
});

test('open(query) starts with the filter applied and typed into the input', () => {
  const { palette, doc } = setup();
  palette.open('zoom');
  deepStrictEqual(palette.results.map((c) => c.id), ['zoom']);
  strictEqual(doc.body.children[0].children[0].children[0].value, 'zoom');
});

test('the palette is a modal dialog that traps Tab and restores focus on close', () => {
  const { palette, doc } = setup();
  const opener = { focus() { this.focused = true; } };
  doc.activeElement = opener;
  palette.open();
  const root = doc.body.children[0];
  const box = root.children[0];
  strictEqual(box.attrs['aria-modal'], 'true');
  strictEqual(box.attrs.role, 'dialog');
  strictEqual(typeof root.handlers.keydown, 'function', 'Tab trap is attached to the overlay');
  palette.close();
  strictEqual(opener.focused, true);
});
