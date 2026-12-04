// =============================================================================
// src/ui/learn/WalkthroughView.js
// -----------------------------------------------------------------------------
// Thin DOM coach mark for a Walkthrough: a card with the step text, progress
// dots and Back / Show me / Next / Skip step / Close, plus a highlight ring around
// the target. Next is disabled until the step's check passed. The card is placed
// by coachPlacement (clear of the target and of `resolveAvoid()` rects), can be
// dragged by its header and minimised. `resolveTarget(target)` returns a client
// rect { left, top, width, height } or null (the card then sits in a free corner).
// =============================================================================

import { coachPlacement } from './coachPlacement.js';

const CARD_WIDTH = 300;
const FALLBACK_HEIGHT = 220;

export class WalkthroughView {
  constructor(doc, { resolveTarget = () => null, resolveAvoid = () => [], onBack = () => {}, onNext = () => {}, onSkip = () => {}, onShow = () => {}, onClose = () => {} } = {}) {
    this._doc = doc;
    this._resolve = resolveTarget;
    this._avoid = resolveAvoid;
    this._handlers = { onBack, onNext, onSkip, onShow, onClose };
    this._walk = null;
    this._dragged = null;
    this._minimised = false;
    this._ring = this._node('div', 'coach-ring');
    this._card = this._node('div', 'coach-card');
    this._card.setAttribute('role', 'dialog');
    this._card.setAttribute('aria-label', 'Walkthrough');
    this._hide();
  }

  get visible() { return this._walk !== null; }

  _node(tag, cls, text) {
    const n = this._doc.createElement(tag);
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  _button(label, onClick, cls = '') {
    const b = this._node('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  _hide() { this._ring.style.display = 'none'; this._card.style.display = 'none'; }

  mount(parent = this._doc.body) {
    parent.appendChild(this._ring);
    parent.appendChild(this._card);
    return this;
  }

  show(walkthrough) { this._walk = walkthrough; this._dragged = null; this._cardKey = null; this.refresh(); }

  close() { this._walk = null; this._cardKey = null; this._hide(); }

  _header(text) {
    const head = this._node('div', 'coach-head');
    head.appendChild(this._node('div', 'coach-kicker', text));
    const min = this._button(this._minimised ? '+' : '\u2013', () => {
      this._minimised = !this._minimised;
      min.textContent = this._minimised ? '+' : '\u2013';
      min.title = this._minimised ? 'Restore the walkthrough card' : 'Minimise the walkthrough card to its header';
      this._card.className = this._minimised ? 'coach-card minimised' : 'coach-card';
      this._placeNow();
    }, 'coach-min');
    min.title = this._minimised ? 'Restore the walkthrough card' : 'Minimise the walkthrough card to its header';
    head.appendChild(min);
    this._enableDrag(head);
    return head;
  }

  _enableDrag(head) {
    let origin = null;
    head.addEventListener('mousedown', (ev) => {
      if (ev.target && ev.target.tagName === 'BUTTON') return;
      origin = { x: ev.clientX, y: ev.clientY, left: parseFloat(this._card.style.left) || 0, top: parseFloat(this._card.style.top) || 0 };
      const move = (e) => {
        this._dragged = { left: origin.left + e.clientX - origin.x, top: origin.top + e.clientY - origin.y };
        this._card.style.left = `${this._dragged.left}px`;
        this._card.style.top = `${this._dragged.top}px`;
      };
      const up = () => { this._doc.removeEventListener?.('mousemove', move); this._doc.removeEventListener?.('mouseup', up); };
      this._doc.addEventListener?.('mousemove', move);
      this._doc.addEventListener?.('mouseup', up);
    });
  }

  refresh() {
    const w = this._walk;
    if (!w) return;
    const { index, total, done } = w.progress();
    const step = w.current;
    // Rebuild the card only when its content changed: replacing the buttons between a mousedown and mouseup
    // swallows the click. Position is refreshed every time (the target may have moved).
    const key = JSON.stringify([w.title, index, total, done, w.passed, step?.title, step?.body, step?.hint, Boolean(step?.show), Boolean(step?.final)]);
    if (key === this._cardKey) { this._placeNow(); return; }
    if (!this._cardKey || JSON.parse(this._cardKey)[1] !== index) this._dragged = null;
    this._cardKey = key;
    this._card.textContent = '';
    this._card.className = this._minimised ? 'coach-card minimised' : 'coach-card';
    this._card.appendChild(this._header(`${w.title}  \u00b7  ${done ? 'Complete' : `Step ${index + 1} of ${total}`}`));
    this._card.appendChild(this._node('div', 'coach-title', done ? 'Well done' : step.title));
    this._card.appendChild(this._node('div', 'coach-body', done ? w.summary : step.body));
    if (!done && step.final) this._card.appendChild(this._node('div', 'coach-note', 'The playhead jumps to the end of the circuit for this step.'));
    if (!done && step.hint) this._card.appendChild(this._node('div', 'coach-hint', step.hint));
    if (!done) this._card.appendChild(this._node('div', w.passed ? 'coach-status passed' : 'coach-status', w.passed ? 'Done. Click Next to continue.' : 'Do the step, or use Show me.'));
    const dots = this._node('div', 'coach-dots');
    for (let i = 0; i < total; i += 1) dots.appendChild(this._node('span', i < index || done ? 'coach-dot done' : i === index ? 'coach-dot current' : 'coach-dot'));
    this._card.appendChild(dots);
    const actions = this._node('div', 'coach-actions');
    const back = this._button('Back', () => this._handlers.onBack());
    back.title = 'Go back to the previous step';
    back.disabled = index === 0 && !done;
    actions.appendChild(back);
    if (!done) {
      if (step.show) {
        const show = this._button('Show me', () => this._handlers.onShow());
        show.title = 'Perform this step for you';
        actions.appendChild(show);
      }
      const next = this._button('Next', () => this._handlers.onNext(), 'selected');
      next.title = w.passed ? 'Continue to the next step' : 'Available once you have done this step';
      next.disabled = !w.passed;
      actions.appendChild(next);
      const skip = this._button('Skip', () => this._handlers.onSkip());
      skip.title = 'Move on without doing this step';
      actions.appendChild(skip);
    }
    const exit = this._button(done ? 'Close' : 'Exit', () => this._handlers.onClose());
    exit.title = done ? 'Close this walkthrough' : 'Leave the walkthrough; your progress is kept';
    actions.appendChild(exit);
    this._card.appendChild(actions);
    this._placeNow();
  }

  _placeNow() {
    const w = this._walk;
    const step = w && w.current;
    this._place(!step || !step.target ? null : this._resolve(step.target));
  }

  _place(rect) {
    const win = this._doc.defaultView;
    const viewport = { width: win ? win.innerWidth : 1280, height: win ? win.innerHeight : 800 };
    this._card.style.display = 'block';
    this._card.style.width = `${CARD_WIDTH}px`;
    const target = rect && rect.width > 0 && rect.height > 0 ? rect : null;
    if (target) {
      this._ring.style.display = 'block';
      this._ring.style.left = `${target.left - 3}px`;
      this._ring.style.top = `${target.top - 3}px`;
      this._ring.style.width = `${target.width + 6}px`;
      this._ring.style.height = `${target.height + 6}px`;
    } else this._ring.style.display = 'none';
    if (this._dragged) { this._card.style.left = `${this._dragged.left}px`; this._card.style.top = `${this._dragged.top}px`; return; }
    const height = this._card.offsetHeight || FALLBACK_HEIGHT;
    const pos = coachPlacement({ target, card: { width: CARD_WIDTH, height }, viewport, avoid: this._avoid() });
    this._card.style.left = `${pos.left}px`;
    this._card.style.top = `${pos.top}px`;
  }
}
