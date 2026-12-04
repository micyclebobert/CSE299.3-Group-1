// =============================================================================
// src/ui/shell/ContextMenu.js
// -----------------------------------------------------------------------------
// The one shared DOM context menu. Items are registered command ids:
//   { command: id, label? } | { separator: true } | { label, submenu: [items] }
// Enabled state, titles and shortcuts all come from the CommandRegistry.
// Keyboard: Up/Down/Home/End move, Enter/Space run, Right opens a submenu,
// Left goes back, Esc closes (focus returns to where it was). Document injected.
// =============================================================================

const MENU_WIDTH = 240;
const ITEM_HEIGHT = 28;

export class ContextMenu {
  constructor(registry, { doc = document, getContext = () => ({}) } = {}) {
    this._registry = registry;
    this._doc = doc;
    this._getContext = getContext;
    this._stack = [];
    this._entries = [];
    this._index = -1;
    this._root = null;
    this._prevFocus = null;
    this._pos = { x: 0, y: 0 };
    this._onOutside = (ev) => { if (this._root && !this._root.contains?.(ev.target)) this.close(); };
  }

  get isOpen() { return this._root !== null; }

  get entries() { return this._entries; }

  get selectedIndex() { return this._index; }

  open(items, x = 0, y = 0) {
    this.close();
    const d = this._doc;
    this._prevFocus = d.activeElement ?? null;
    this._pos = { x, y };
    const root = d.createElement('div');
    root.className = 'context-menu';
    root.setAttribute('role', 'menu');
    root.setAttribute('aria-label', 'Context menu');
    root.setAttribute('tabindex', '-1');
    root.style.outline = 'none';
    root.addEventListener('keydown', (ev) => { this.handleKey(ev); });
    root.addEventListener('contextmenu', (ev) => { ev.preventDefault?.(); });
    (d.body ?? d.documentElement).appendChild(root);
    this._root = root;
    this._stack = [items];
    this._show(0);
    if (typeof d.addEventListener === 'function') d.addEventListener('pointerdown', this._onOutside, true);
  }

  close() {
    if (!this._root) return;
    if (typeof this._doc.removeEventListener === 'function') this._doc.removeEventListener('pointerdown', this._onOutside, true);
    if (typeof this._root.remove === 'function') this._root.remove();
    this._root = null;
    this._entries = [];
    this._stack = [];
    this._index = -1;
    const prev = this._prevFocus;
    this._prevFocus = null;
    if (prev && typeof prev.focus === 'function') prev.focus();
  }

  _resolve(items) {
    const ctx = this._getContext();
    const out = [];
    for (const item of items) {
      if (item.separator) { if (out.length && !out[out.length - 1].separator) out.push({ separator: true }); continue; }
      if (item.submenu) {
        out.push({ label: item.label, submenu: item.submenu, enabled: item.submenu.length > 0, shortcut: '▸' });
        continue;
      }
      const command = this._registry.get(item.command);
      if (!command) continue;
      out.push({
        id: command.id,
        label: item.label ?? command.menuLabel ?? command.title,
        enabled: this._registry.isEnabled(command.id, ctx),
        shortcut: this._registry.shortcut(command.id),
      });
    }
    while (out.length && out[out.length - 1].separator) out.pop();
    return out;
  }

  _show(focusIndex) {
    this._entries = this._resolve(this._stack[this._stack.length - 1]);
    this._index = this._selectable(focusIndex - 1, 1);
    this._render();
  }

  // First selectable entry at or after `from + step` walking in `step` direction (wraps); -1 if none.
  _selectable(from, step) {
    const n = this._entries.length;
    for (let k = 1; k <= n; k++) {
      const i = (((from + step * k) % n) + n) % n;
      if (!this._entries[i].separator && this._entries[i].enabled) return i;
    }
    return -1;
  }

  move(step) {
    if (this._index < 0) return;
    this._index = this._selectable(this._index, step);
    this._render();
  }

  activate(index = this._index) {
    const entry = this._entries[index];
    if (!entry || entry.separator || !entry.enabled) return false;
    if (entry.submenu) {
      this._stack.push(entry.submenu);
      this._show(0);
      return true;
    }
    const ctx = this._getContext();
    this.close();
    return this._registry.run(entry.id, ctx);
  }

  back() {
    if (this._stack.length <= 1) return false;
    this._stack.pop();
    this._show(0);
    return true;
  }

  handleKey(ev) {
    const stop = () => { ev.preventDefault?.(); ev.stopPropagation?.(); };
    switch (ev.key) {
      case 'ArrowDown': stop(); this.move(1); break;
      case 'ArrowUp': stop(); this.move(-1); break;
      case 'Home': stop(); this._index = this._selectable(-1, 1); this._render(); break;
      case 'End': stop(); this._index = this._selectable(this._entries.length, -1); this._render(); break;
      case 'Enter': case ' ': stop(); this.activate(); break;
      case 'ArrowRight': stop(); if (this._entries[this._index]?.submenu) this.activate(); break;
      case 'ArrowLeft': stop(); this.back(); break;
      case 'Escape': stop(); this.close(); break;
      case 'Tab': stop(); break;
      default: break;
    }
  }

  _render() {
    const root = this._root;
    if (!root) return;
    const d = this._doc;
    root.textContent = '';
    let focusEl = null;
    this._entries.forEach((entry, i) => {
      if (entry.separator) {
        const hr = d.createElement('div');
        hr.className = 'context-menu-separator';
        hr.setAttribute('role', 'separator');
        root.appendChild(hr);
        return;
      }
      const btn = d.createElement('button');
      btn.type = 'button';
      btn.className = 'context-menu-item';
      btn.setAttribute('role', 'menuitem');
      btn.setAttribute('tabindex', i === this._index ? '0' : '-1');
      if (!entry.enabled) { btn.disabled = true; btn.setAttribute('aria-disabled', 'true'); }
      if (i === this._index) { btn.classList.add('selected'); focusEl = btn; }
      const label = d.createElement('span');
      label.className = 'context-menu-label';
      label.textContent = entry.label;
      const key = d.createElement('kbd');
      key.className = 'context-menu-shortcut';
      key.textContent = entry.shortcut;
      btn.appendChild(label);
      btn.appendChild(key);
      btn.addEventListener('click', () => { this.activate(i); });
      root.appendChild(btn);
    });
    const view = d.defaultView;
    const maxX = view ? view.innerWidth - MENU_WIDTH - 8 : Infinity;
    const maxY = view ? view.innerHeight - this._entries.length * ITEM_HEIGHT - 8 : Infinity;
    root.style.left = `${Math.max(0, Math.min(this._pos.x, maxX))}px`;
    root.style.top = `${Math.max(0, Math.min(this._pos.y, maxY))}px`;
    const target = focusEl ?? root;
    if (typeof target.focus === 'function') target.focus();
  }
}
