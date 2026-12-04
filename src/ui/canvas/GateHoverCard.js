// =============================================================================
// src/ui/canvas/GateHoverCard.js
// -----------------------------------------------------------------------------
// DOM tooltip shown after the pointer rests on a canvas gate. Timers and the
// document are injected so the delay logic is testable without a browser.
// =============================================================================

import { gateHoverInfo, formatTheta } from './gateHoverInfo.js';

const HOVER_DELAY_MS = 400;

export class GateHoverCard {
  constructor(doc, { viewport = () => ({ width: doc.defaultView?.innerWidth ?? Infinity, height: doc.defaultView?.innerHeight ?? Infinity }), delayMs = HOVER_DELAY_MS, gateInfo = null, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) } = {}) {
    this._viewport = viewport;
    this._anchor = null;
    this._gateInfo = gateInfo;
    this._delayMs = delayMs;
    this._setTimer = setTimer;
    this._clearTimer = clearTimer;
    this._timer = null;
    this._context = null;
    this._key = null;
    this._el = doc.createElement('div');
    this._el.className = 'gate-hover-card';
    this._el.style.display = 'none';
    this._title = doc.createElement('div');
    this._title.className = 'gate-hover-title';
    this._body = doc.createElement('div');
    this._body.className = 'gate-hover-body';
    this._theta = doc.createElement('div');
    this._theta.className = 'gate-hover-theta';
    this._el.appendChild(this._title);
    this._el.appendChild(this._body);
    this._lines = doc.createElement('div');
    this._lines.className = 'gate-hover-lines';
    this._hint = doc.createElement('div');
    this._hint.className = 'gate-hover-hint';
    this._el.appendChild(this._theta);
    this._el.appendChild(this._lines);
    this._el.appendChild(this._hint);
    if (doc.body) doc.body.appendChild(this._el);
  }

  get element() { return this._el; }
  get visible() { return this._el.style.display !== 'none'; }

  // Called on every pointer move over a gate; the card appears once the pointer rests on the same gate.
  // `anchor` ({left, top, right, bottom} in client pixels) is the hovered gate box the card must not cover.
  point(gate, key, clientX, clientY, anchor = null, context = null) {
    if (!gate) { this.hide(); return; }
    if (key === this._key) {
      if (this.visible && !anchor) this._place(clientX, clientY);
      return;
    }
    this.hide();
    this._key = key;
    this._anchor = anchor;
    this._context = context;
    this._timer = this._setTimer(() => { this._timer = null; this._show(gate, clientX, clientY); }, this._delayMs);
  }

  hide() {
    if (this._timer !== null) { this._clearTimer(this._timer); this._timer = null; }
    this._key = null;
    this._el.style.display = 'none';
  }

  _show(gate, clientX, clientY) {
    const info = gate.legend || gateHoverInfo(gate, this._gateInfo, this._context);
    if (!info) return;
    this._title.textContent = info.title;
    this._body.textContent = info.description;
    this._theta.textContent = info.theta === null ? '' : formatTheta(info.theta);
    this._theta.style.display = info.theta === null ? 'none' : 'block';
    const lines = info.lines ?? [];
    this._lines.textContent = lines.join('\n');
    this._lines.style.display = lines.length ? 'block' : 'none';
    this._hint.textContent = info.hint ?? '';
    this._hint.style.display = info.hint ? 'block' : 'none';
    this._el.style.display = 'block';
    this._place(clientX, clientY);
  }

  // Below the anchor box (flipping above near the bottom edge, clamped at the right edge); pointer-offset without one.
  _place(clientX, clientY) {
    const a = this._anchor;
    if (!a) {
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
      this._el.style.left = `${clientX + 14}px`;
      this._el.style.top = `${clientY + 16}px`;
      return;
    }
    const { width, height } = this._viewport();
    const w = this._el.offsetWidth || 0;
    const h = this._el.offsetHeight || 0;
    const gap = 6;
    const top = a.bottom + gap + h > height ? Math.max(0, a.top - gap - h) : a.bottom + gap;
    const left = Math.max(0, Math.min(a.left, width - w - gap));
    this._el.style.left = `${left}px`;
    this._el.style.top = `${top}px`;
  }
}
