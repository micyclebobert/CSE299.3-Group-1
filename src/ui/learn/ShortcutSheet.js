// =============================================================================
// src/ui/learn/ShortcutSheet.js
// -----------------------------------------------------------------------------
// Modal sheet listing every keyboard shortcut, grouped by command category.
// `groups()` is injected (shortcutGroups over the CommandRegistry) and read on
// each open, so the sheet always matches the live bindings. Esc or a click on
// the backdrop closes it; focus returns to the previously focused element.
// =============================================================================

import { trapFocus } from '../shell/_focusTrap.js';

export class ShortcutSheet {
  constructor(doc, groups) {
    this._doc = doc;
    this._groups = groups;
    this._root = null;
    this._prevFocus = null;
    this._release = null;
  }

  get isOpen() { return this._root !== null; }

  _node(tag, cls, text) {
    const n = this._doc.createElement(tag);
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  open() {
    if (this._root) return;
    this._prevFocus = this._doc.activeElement ?? null;
    const root = this._node('div', 'shortcut-overlay');
    const box = this._node('div', 'shortcut-sheet');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Keyboard shortcuts');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('tabindex', '-1');
    const head = this._node('div', 'shortcut-head');
    head.appendChild(this._node('div', 'shortcut-title', 'Keyboard shortcuts'));
    const close = this._node('button', 'shortcut-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.title = 'Close (Esc)';
    close.addEventListener('click', () => this.close());
    head.appendChild(close);
    box.appendChild(head);
    const body = this._node('div', 'shortcut-body');
    for (const group of this._groups()) {
      const col = this._node('section', 'shortcut-group');
      col.appendChild(this._node('h3', 'shortcut-category', group.category));
      for (const item of group.items) {
        const line = this._node('div', 'shortcut-line');
        line.appendChild(this._node('span', 'shortcut-name', item.title));
        line.appendChild(this._node('kbd', 'shortcut-keys', item.keys));
        col.appendChild(line);
      }
      body.appendChild(col);
    }
    box.appendChild(body);
    root.appendChild(box);
    root.addEventListener('click', (ev) => { if (ev.target === root) this.close(); });
    root.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation?.(); this.close(); } });
    this._doc.body.appendChild(root);
    this._release = trapFocus(root, { doc: this._doc });
    this._root = root;
    if (typeof box.focus === 'function') box.focus();
  }

  close() {
    if (!this._root) return;
    if (this._release) { this._release(); this._release = null; }
    if (typeof this._root.remove === 'function') this._root.remove();
    this._root = null;
    if (this._prevFocus && typeof this._prevFocus.focus === 'function') this._prevFocus.focus();
    this._prevFocus = null;
  }

  toggle() { if (this._root) this.close(); else this.open(); }
}
