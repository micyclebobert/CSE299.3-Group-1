// =============================================================================
// src/ui/commands/CommandPalette.js
// -----------------------------------------------------------------------------
// DOM overlay: filter input + result list (title, category, shortcut).
// Arrow keys move, Enter runs, Esc closes. All palette keys stop propagation so
// the global key dispatcher never sees them. Document is injected for testing.
// =============================================================================

import { trapFocus } from '../shell/focusTrap.js';

export class CommandPalette {
  constructor(registry, getContext = () => ({}), doc = document) {
    this._registry = registry;
    this._getContext = getContext;
    this._doc = doc;
    this._results = [];
    this._index = 0;
    this._root = null;
    this._input = null;
    this._list = null;
    this._prevFocus = null;
    this._release = null;
  }

  get isOpen() { return this._root !== null; }

  get results() { return this._results; }

  get selectedIndex() { return this._index; }

  open(query = '') {
    if (this._root) { this._input.focus(); return; }
    const d = this._doc;
    this._prevFocus = d.activeElement ?? null;
    const root = d.createElement('div');
    root.className = 'command-palette-overlay';
    const box = d.createElement('div');
    box.className = 'command-palette';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Command palette');
    box.setAttribute('aria-modal', 'true');
    const input = d.createElement('input');
    input.type = 'text';
    input.className = 'command-palette-input';
    input.placeholder = 'Type a command…';
    input.setAttribute('aria-label', 'Command search');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'command-palette-list');
    const list = d.createElement('ul');
    list.className = 'command-palette-list';
    list.setAttribute('role', 'listbox');
    list.id = 'command-palette-list';
    box.appendChild(input);
    box.appendChild(list);
    root.appendChild(box);
    input.addEventListener('input', () => { this.setQuery(input.value); });
    input.addEventListener('keydown', (ev) => { this.handleKey(ev); });
    root.addEventListener('pointerdown', (ev) => { if (ev.target === root) this.close(); });
    (d.body ?? d.documentElement).appendChild(root);
    this._release = trapFocus(root, { doc: d });
    this._root = root;
    this._input = input;
    this._list = list;
    input.value = query;
    this.setQuery(query);
    input.focus();
  }

  close() {
    if (!this._root) return;
    if (this._release) { this._release(); this._release = null; }
    if (typeof this._root.remove === 'function') this._root.remove();
    this._root = null;
    this._input = null;
    this._list = null;
    const prev = this._prevFocus;
    this._prevFocus = null;
    if (prev && typeof prev.focus === 'function') prev.focus();
  }

  toggle() { if (this._root) this.close(); else this.open(); }

  setQuery(query) {
    this._results = this._registry.search(query, this._getContext());
    this._index = 0;
    this._render();
  }

  move(delta) {
    const n = this._results.length;
    if (n === 0) return;
    this._index = (this._index + delta + n) % n;
    this._render();
  }

  activate(index = this._index) {
    const command = this._results[index];
    if (!command) return false;
    const ctx = this._getContext();
    if (!this._registry.isEnabled(command.id, ctx)) return false;
    this.close();
    return this._registry.run(command.id, ctx);
  }

  handleKey(ev) {
    if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
    const key = ev.key;
    if (key === 'ArrowDown') { ev.preventDefault(); this.move(1); }
    else if (key === 'ArrowUp') { ev.preventDefault(); this.move(-1); }
    else if (key === 'Enter') { ev.preventDefault(); this.activate(); }
    else if (key === 'Escape') { ev.preventDefault(); this.close(); }
  }

  _render() {
    const list = this._list;
    if (!list) return;
    const d = this._doc;
    const ctx = this._getContext();
    list.textContent = '';
    this._results.forEach((c, i) => {
      const li = d.createElement('li');
      li.className = 'command-palette-item';
      li.setAttribute('role', 'option');
      const enabled = this._registry.isEnabled(c.id, ctx);
      if (i === this._index) li.classList.add('selected');
      if (!enabled) li.classList.add('disabled');
      li.setAttribute('aria-selected', i === this._index ? 'true' : 'false');
      const title = d.createElement('span');
      title.className = 'command-palette-title';
      title.textContent = c.title;
      const cat = d.createElement('span');
      cat.className = 'command-palette-category';
      cat.textContent = c.category;
      const key = d.createElement('kbd');
      key.className = 'command-palette-shortcut';
      key.textContent = this._registry.shortcut(c.id);
      li.appendChild(title);
      li.appendChild(cat);
      li.appendChild(key);
      li.addEventListener('click', () => { this.activate(i); });
      list.appendChild(li);
    });
    const sel = list.children && list.children[this._index];
    if (sel && typeof sel.scrollIntoView === 'function') sel.scrollIntoView({ block: 'nearest' });
  }
}

export { CommandPalette as commandPalette };
