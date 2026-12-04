import { test } from 'node:test';
import { strictEqual } from 'assert';
import { bindCommandButtons, bindCommandAttributes, commandButtonTitle } from '../../../src/ui/commands/_commandButtons.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

function button() {
  const el = { title: '', attrs: {}, handlers: [], setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, h) { this.handlers.push(h); } };
  return el;
}

test('tooltips include the shortcut and bound buttons run the command', () => {
  const reg = new CommandRegistry();
  let runs = 0;
  reg.register({ id: 'undo', title: 'Undo', buttonId: 'u', bind: true, keybinding: 'Ctrl+Z', run: () => { runs += 1; } });
  reg.register({ id: 'plain', title: 'Plain', buttonId: 'p', run() {} });
  reg.register({ id: 'gone', title: 'Gone', buttonId: 'nope', bind: true, run() {} });
  const els = { u: button(), p: button() };
  els.p.title = 'Custom tip';
  const bound = bindCommandButtons(reg, { getElementById: (id) => els[id] ?? null });
  strictEqual(bound, 1);
  strictEqual(els.u.title, 'Undo (Ctrl+Z)');
  strictEqual(els.u.attrs['aria-keyshortcuts'], 'Control+Z');
  strictEqual(els.p.title, 'Custom tip');
  els.u.handlers[0]();
  strictEqual(runs, 1);
  strictEqual(commandButtonTitle(reg, reg.get('plain')), 'Plain');
});

test('data-command elements run their registered command on click', () => {
  const reg = new CommandRegistry();
  let runs = 0;
  reg.register({ id: 'palette.open', run: () => { runs += 1; } });
  const known = { dataset: { command: 'palette.open' }, handlers: [], addEventListener(t, h) { this.handlers.push(h); } };
  const unknown = { dataset: { command: 'nope' }, handlers: [], addEventListener(t, h) { this.handlers.push(h); } };
  strictEqual(bindCommandAttributes(reg, { querySelectorAll: () => [known, unknown] }), 1);
  known.handlers[0]();
  strictEqual(runs, 1);
  strictEqual(unknown.handlers.length, 0);
});
