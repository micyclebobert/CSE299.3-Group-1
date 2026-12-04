import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws, ok } from 'assert';
import { CommandRegistry, fuzzyScore } from '../../../src/ui/commands/CommandRegistry.js';

test('register validates and rejects duplicates', () => {
  const r = new CommandRegistry();
  r.register({ id: 'x', run() {} });
  throws(() => r.register({ id: 'x', run() {} }));
  throws(() => r.register({ id: 'y' }));
  throws(() => r.register({ run() {} }));
  strictEqual(r.has('x'), true);
  strictEqual(r.get('x').category, 'General');
});

test('run respects when() and passes the context', () => {
  const r = new CommandRegistry();
  const seen = [];
  r.register({ id: 'c', when: (ctx) => ctx.ok, run: (ctx) => seen.push(ctx) });
  strictEqual(r.run('c', { ok: false }), false);
  strictEqual(r.run('c', { ok: true }), true);
  strictEqual(r.run('missing'), false);
  strictEqual(seen.length, 1);
  strictEqual(r.isEnabled('missing'), false);
});

test('shortcut shows the first chord formatted', () => {
  const r = new CommandRegistry();
  r.register({ id: 'a', keybinding: ['Ctrl+Shift+Z', 'Ctrl+Y'], run() {} });
  r.register({ id: 'b', run() {} });
  strictEqual(r.shortcut('a'), 'Ctrl+Shift+Z');
  strictEqual(r.shortcut('b'), '');
});

test('fuzzy search matches subsequences, ranks prefix first, and demotes disabled', () => {
  const r = new CommandRegistry();
  r.register({ id: 'zoom', title: 'Zoom In', category: 'View', run() {} });
  r.register({ id: 'sim', title: 'Simulate', category: 'Circuit', run() {} });
  r.register({ id: 'off', title: 'Simple Off', category: 'Circuit', when: () => false, run() {} });
  deepStrictEqual(r.search('zi').map((c) => c.id), ['zoom']);
  deepStrictEqual(r.search('sim').map((c) => c.id), ['sim', 'off']);
  deepStrictEqual(r.search('circuit sim').map((c) => c.id).slice(0, 1), ['sim']);
  strictEqual(r.search('qqq').length, 0);
  strictEqual(r.search('').length, 3);
  ok(fuzzyScore('abc', 'a-b-c') > 0);
  strictEqual(fuzzyScore('ba', 'ab'), 0);
});

test('aliases resolve to the same command and hidden commands stay out of search', () => {
  const r = new CommandRegistry();
  const log = [];
  r.register({ id: 'debug.restart', title: 'Restart', category: 'Debugger', aliases: ['circuit.rewind'], keybinding: 'Ctrl+Home', run: () => log.push('r') });
  r.register({ id: 'library.open', title: 'Open Saved', category: 'File', hidden: true, when: (ctx) => Boolean(ctx.name), run: (ctx) => log.push(ctx.name) });
  ok(r.has('circuit.rewind'));
  strictEqual(r.get('circuit.rewind').id, 'debug.restart');
  strictEqual(r.shortcut('circuit.rewind'), 'Ctrl+Home');
  r.run('circuit.rewind');
  strictEqual(r.run('library.open'), false, 'needs a name in the context');
  r.run('library.open', { name: 'Bell' });
  deepStrictEqual(log, ['r', 'Bell']);
  deepStrictEqual(r.search('open').map((c) => c.id), []);
  deepStrictEqual(r.list().map((c) => c.id), ['debug.restart', 'library.open'], 'aliases are not listed twice');
  throws(() => r.register({ id: 'x', title: 'X', aliases: ['circuit.rewind'], run() {} }), /Duplicate/);
});
