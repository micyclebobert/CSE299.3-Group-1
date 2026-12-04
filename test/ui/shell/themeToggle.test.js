import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { themeToggle } from '../../../src/ui/shell/themeToggle.js';
import { THEME_STORAGE_KEY } from '../../../src/ui/style/theme.js';

function fakeStorage(initial) {
  const map = new Map(initial ? [[THEME_STORAGE_KEY, initial]] : []);
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v), map };
}
function fakeButton() {
  const handlers = [];
  return { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_t, h) { handlers.push(h); }, click() { handlers.forEach((h) => h()); } };
}

test('defaults to dark and persists a toggle to light and back', () => {
  const root = { dataset: {} };
  const storage = fakeStorage();
  const button = fakeButton();
  const seen = [];
  const t = themeToggle(root, storage, button, (n) => seen.push(n));
  strictEqual(root.dataset.theme, 'dark');
  button.click();
  strictEqual(root.dataset.theme, 'light');
  strictEqual(storage.map.get(THEME_STORAGE_KEY), 'light');
  strictEqual(button.attrs['aria-pressed'], 'true');
  strictEqual(t.toggle(), 'dark');
  strictEqual(storage.map.get(THEME_STORAGE_KEY), 'dark');
  deepStrictEqual(seen, ['light', 'dark']);
});

test('restores persisted light theme and ignores junk values', () => {
  const root = { dataset: {} };
  themeToggle(root, fakeStorage('light'), null);
  strictEqual(root.dataset.theme, 'light');
  const root2 = { dataset: {} };
  themeToggle(root2, fakeStorage('purple'), null);
  strictEqual(root2.dataset.theme, 'dark');
});

test('survives throwing storage', () => {
  const root = { dataset: {} };
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const t = themeToggle(root, bad, null);
  strictEqual(t.toggle(), 'light');
});
