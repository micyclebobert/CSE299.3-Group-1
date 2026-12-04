import { test } from 'node:test';
import { strictEqual } from 'assert';
import { systemClipboard } from '../../../src/ui/commands/systemClipboard.js';

test('writes and reads through navigator.clipboard', async () => {
  let held = '';
  const board = systemClipboard({ clipboard: { writeText: async (t) => { held = t; }, readText: async () => held } });
  strictEqual(await board.write('{"a":1}'), true);
  strictEqual(await board.read(), '{"a":1}');
});

test('every failure resolves quietly: no API, denied permission, empty clipboard', async () => {
  const none = systemClipboard(null);
  strictEqual(await none.write('x'), false);
  strictEqual(await none.read(), null);
  const denied = systemClipboard({ clipboard: { writeText: async () => { throw new Error('denied'); }, readText: async () => { throw new Error('denied'); } } });
  strictEqual(await denied.write('x'), false);
  strictEqual(await denied.read(), null);
  strictEqual(await systemClipboard({ clipboard: { readText: async () => '' } }).read(), null);
});
