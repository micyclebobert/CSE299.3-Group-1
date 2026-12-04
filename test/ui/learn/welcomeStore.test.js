import { test } from 'node:test';
import { strictEqual } from 'assert';
import { welcomeStore } from '../../../src/ui/learn/welcomeStore.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };

test('defaults to showing, persists a change and survives a reload', () => {
  const storage = memory();
  strictEqual(welcomeStore(storage).showOnStartup(), true);
  welcomeStore(storage).setShowOnStartup(false);
  strictEqual(welcomeStore(storage).showOnStartup(), false);
  welcomeStore(storage).setShowOnStartup(true);
  strictEqual(welcomeStore(storage).showOnStartup(), true);
});

test('missing or throwing storage falls back to the default', () => {
  strictEqual(welcomeStore(null).showOnStartup(), true);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  strictEqual(welcomeStore(broken).showOnStartup(), true);
  welcomeStore(broken).setShowOnStartup(false);
});
