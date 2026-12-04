// =============================================================================
// src/ui/learn/GlossaryTip.js
// -----------------------------------------------------------------------------
// One floating tooltip for every `.gloss[data-term]` node. Delegated listeners
// on the document show the definition on hover or keyboard focus and hide it on
// leave, blur or Escape. DOM-only; the document is injected.
// =============================================================================

import { glossaryEntry } from './glossary.js';

const termOf = (target) => {
  const node = target && typeof target.closest === 'function' ? target.closest('.gloss') : null;
  const key = node && node.dataset ? node.dataset.term : null;
  return key && glossaryEntry(key) ? { node, key } : null;
};

export class GlossaryTip {
  constructor(doc) {
    this._doc = doc;
    this._el = doc.createElement('div');
    this._el.className = 'gloss-tip';
    this._el.setAttribute('role', 'tooltip');
    this._el.style.display = 'none';
    this._title = doc.createElement('div');
    this._title.className = 'gloss-tip-title';
    this._body = doc.createElement('div');
    this._body.className = 'gloss-tip-body';
    this._el.appendChild(this._title);
    this._el.appendChild(this._body);
    this._shown = null;
  }

  get shownKey() { return this._shown; }

  attach() {
    const d = this._doc;
    if (d.body) d.body.appendChild(this._el);
    if (typeof d.addEventListener !== 'function') return this;
    const show = (ev) => { const hit = termOf(ev.target); if (hit) this.show(hit.key, hit.node); };
    const hide = (ev) => { if (termOf(ev.target)) this.hide(); };
    d.addEventListener('mouseover', show);
    d.addEventListener('focusin', show);
    d.addEventListener('mouseout', hide);
    d.addEventListener('focusout', hide);
    d.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') this.hide(); });
    return this;
  }

  show(key, anchor) {
    const entry = glossaryEntry(key);
    if (!entry) return;
    this._title.textContent = entry.term;
    this._body.textContent = entry.definition;
    const rect = anchor && typeof anchor.getBoundingClientRect === 'function' ? anchor.getBoundingClientRect() : { left: 0, bottom: 0 };
    const win = this._doc.defaultView;
    const maxLeft = win ? Math.max(0, win.innerWidth - 280) : rect.left;
    this._el.style.left = `${Math.max(0, Math.min(rect.left, maxLeft))}px`;
    this._el.style.top = `${rect.bottom + 6}px`;
    this._el.style.display = 'block';
    this._shown = key;
  }

  hide() {
    this._el.style.display = 'none';
    this._shown = null;
  }
}
