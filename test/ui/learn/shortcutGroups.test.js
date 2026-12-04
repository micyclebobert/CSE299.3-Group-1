import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { shortcutGroups } from '../../../src/ui/learn/shortcutGroups.js';

test('lists only bound commands, grouped by category, from the registry', () => {
  const r = new CommandRegistry();
  const run = () => {};
  r.register({ id: 'a', title: 'Undo', category: 'Edit', keybinding: 'Ctrl+Z', run });
  r.register({ id: 'b', title: 'Redo', category: 'Edit', keybinding: ['Ctrl+Shift+Z', 'Ctrl+Y'], run });
  r.register({ id: 'c', title: 'No keys', category: 'Edit', run });
  r.register({ id: 'd', title: 'Step', category: 'Debugger', keybinding: 'F10', run });
  const groups = shortcutGroups(r);
  deepStrictEqual(groups.map((g) => g.category), ['Browser', 'Debugger', 'Edit']);
  deepStrictEqual(groups[2].items.map((i) => i.title), ['Redo', 'Undo']);
  strictEqual(groups[2].items[0].keys.split(' / ').length, 2);
  r.register({ id: 'e', title: 'Later', category: 'Edit', keybinding: 'F1', run });
  strictEqual(shortcutGroups(r)[2].items.length, 3, 'a later registration shows up');
});

test('drops a redundant category prefix from titles inside their group', () => {
  const r = new CommandRegistry();
  r.register({ id: 'a', title: 'Debugger: Step', category: 'Debugger', keybinding: 'F10', run: () => {} });
  r.register({ id: 'b', title: 'Debugger: Other', category: 'Edit', keybinding: 'F9', run: () => {} });
  const groups = shortcutGroups(r);
  strictEqual(groups[1].items[0].title, 'Step');
  strictEqual(groups[2].items[0].title, 'Debugger: Other');
});

test('documents Ctrl+R for reloading, since F5 continues the debugger', () => {
  const browser = shortcutGroups(new CommandRegistry()).find((g) => g.category === 'Browser');
  strictEqual(browser.items[0].keys, 'Ctrl+R');
  strictEqual(browser.items[0].title.includes('F5'), true);
});
