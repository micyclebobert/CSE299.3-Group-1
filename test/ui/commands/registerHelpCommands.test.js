import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { registerHelpCommands } from '../../../src/ui/commands/registerHelpCommands.js';
import { createKeyDispatcher } from '../../../src/ui/commands/_keybindings.js';

test('Help: Keyboard Shortcuts toggles the sheet and answers the ? key', () => {
  const r = new CommandRegistry();
  const calls = [];
  registerHelpCommands(r, { sheet: { toggle: () => calls.push('toggle') } });
  strictEqual(r.get('help.shortcuts').title, 'Help: Keyboard Shortcuts');
  r.run('help.shortcuts');
  const key = createKeyDispatcher(r);
  strictEqual(key({ key: '?', shiftKey: true, target: { tagName: 'DIV' }, preventDefault() {} }), true);
  strictEqual(key({ key: '?', shiftKey: true, target: { tagName: 'INPUT' }, preventDefault() {} }), false);
  deepStrictEqual(calls, ['toggle', 'toggle']);
});
