import { test } from 'node:test';
import { strictEqual } from 'assert';
import { safeStorage } from '../../../src/ui/shell/safeStorage.js';

test('safeStorage returns the real storage when available', () => {
  const real = { getItem: () => 'x', setItem() {}, removeItem() {} };
  strictEqual(safeStorage({ localStorage: real }), real);
});

test('safeStorage returns an inert store when the getter throws or storage is missing', () => {
  const blocked = { get localStorage() { throw new Error('SecurityError'); } };
  for (const win of [blocked, {}, null]) {
    const s = safeStorage(win);
    strictEqual(s.getItem('k'), null);
    s.setItem('k', 'v');
    s.removeItem('k');
  }
});
