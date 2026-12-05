import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { bindPaletteActions } from '../../../src/ui/sidebar/_paletteActions.js';

function setup(entries = {}) {
  const handlers = {};
  const log = [];
  const paletteEl = { addEventListener: (t, fn) => { handlers[t] = fn; } };
  const app = { findEntry: (n) => entries[n] ?? null };
  bindPaletteActions(paletteEl, app, { open: (n) => log.push(['open', n]), openBuiltin: (e) => log.push(['builtin', e.label]), remove: (n) => log.push(['remove', n]) });
  const target = (name) => ({ closest: () => ({ dataset: { name } }) });
  const ev = (name, extra = {}) => ({ target: target(name), preventDefault() {}, stopPropagation() {}, ...extra });
  return { handlers, log, ev };
}

test('double-click opens a user subcircuit, or a copy of a built-in one, but not a plain gate', () => {
  const { handlers, log, ev } = setup({ Bell: { builtin: true, label: 'Bell State' }, H: { label: 'H' } });
  handlers.dblclick(ev('user:Mine'));
  handlers.dblclick(ev('Bell'));
  handlers.dblclick(ev('H'));
  deepStrictEqual(log, [['open', 'Mine'], ['builtin', 'Bell State']]);
});

test('right-click and Delete remove user subcircuits only', () => {
  const { handlers, log, ev } = setup();
  let prevented = 0;
  handlers.contextmenu(ev('user:Mine', { preventDefault() { prevented += 1; } }));
  handlers.contextmenu(ev('H'));
  handlers.keydown(ev('user:Other', { key: 'Delete' }));
  handlers.keydown(ev('user:Skipped', { key: 'a' }));
  deepStrictEqual(log, [['remove', 'Mine'], ['remove', 'Other']]);
  strictEqual(prevented, 1);
});

test('a missing palette element is tolerated', () => {
  bindPaletteActions(null, {}, {});
});
