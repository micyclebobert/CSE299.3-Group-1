import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'node:assert';
import { saveMenuButton } from '../../../src/ui/shell/saveMenuButton.js';

function build(commands = 'circuit.saveAs circuit.saveSubcircuit', known = ['circuit.saveAs', 'circuit.saveSubcircuit']) {
  const handlers = {};
  const attrs = {};
  const button = {
    dataset: { menuCommands: commands }, ownerDocument: { addEventListener() {} },
    addEventListener(t, fn) { handlers[t] = fn; }, setAttribute(k, v) { attrs[k] = v; },
    getBoundingClientRect: () => ({ left: 40, bottom: 30 }),
  };
  const opened = [];
  saveMenuButton(button, { has: (id) => known.includes(id) }, { openMenu: (items, x, y) => opened.push({ items, x, y }) });
  return { handlers, attrs, opened };
}

test('clicking the arrow opens the menu of its commands just below the button', () => {
  const { handlers, attrs, opened } = build();
  handlers.click();
  deepStrictEqual(opened, [{ items: [{ command: 'circuit.saveAs' }, { command: 'circuit.saveSubcircuit' }], x: 40, y: 32 }]);
  strictEqual(attrs['aria-expanded'], 'true');
});

test('ArrowDown opens it too, and unregistered commands are left out', () => {
  const { handlers, opened } = build('circuit.saveAs nope', ['circuit.saveAs']);
  let prevented = false;
  handlers.keydown({ key: 'ArrowDown', preventDefault() { prevented = true; } });
  ok(prevented);
  deepStrictEqual(opened[0].items, [{ command: 'circuit.saveAs' }]);
});

test('with no known command nothing opens, and a missing button is tolerated', () => {
  const { handlers, opened } = build('nope', []);
  handlers.click();
  strictEqual(opened.length, 0);
  strictEqual(saveMenuButton(null, { has: () => true }, { openMenu() {} }), null);
});
