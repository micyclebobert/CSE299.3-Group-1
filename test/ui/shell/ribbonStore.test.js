import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { ribbonStore, RIBBON_STORAGE_KEY } from '../../../src/ui/shell/ribbonStore.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('saved ribbon mode round-trips; unknown or missing values load as off', () => {
  const storage = memory();
  const store = ribbonStore(storage);
  strictEqual(store.load(), 'off');
  store.save('bloch');
  strictEqual(store.load(), 'bloch');
  storage.setItem(RIBBON_STORAGE_KEY, 'garbage');
  strictEqual(store.load(), 'off');
});

test('throwing storage never breaks load or save', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const store = ribbonStore(broken);
  strictEqual(store.load(), 'off');
  store.save('bloch');
});
