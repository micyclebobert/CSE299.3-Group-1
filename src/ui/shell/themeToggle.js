import { THEME_STORAGE_KEY, getTheme } from '../style/theme.js';

// Applies the persisted theme to `root` and wires `button` to flip dark/light.
// `root` needs `dataset`; `storage` needs getItem/setItem (both injectable for tests).
export function themeToggle(root, storage, button, onChange) {
  const read = () => { try { return storage.getItem(THEME_STORAGE_KEY); } catch { return null; } };
  const write = (name) => { try { storage.setItem(THEME_STORAGE_KEY, name); } catch { /* storage unavailable */ } };
  const name = (value) => (getTheme(value) === getTheme('light') ? 'light' : 'dark');
  const apply = (value) => {
    root.dataset.theme = name(value);
    if (button) button.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
  };
  const toggle = () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    apply(next);
    write(next);
    if (onChange) onChange(next);
    return next;
  };
  apply(read());
  if (button) button.addEventListener('click', toggle);
  return { toggle, current: () => root.dataset.theme };
}
