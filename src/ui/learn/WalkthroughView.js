// =============================================================================
// src/ui/learn/WalkthroughView.js
// -----------------------------------------------------------------------------
// Thin DOM coach mark for a Walkthrough: a small card anchored under the step
// target with the step text, progress dots and Back / Next / Skip, plus a
// highlight ring around the target. `resolveTarget(target)` returns a client
// rect { left, top, width, height } or null (the card then floats bottom-right).
// =============================================================================

const CARD_WIDTH = 300;
const GAP = 10;

export class WalkthroughView {
  constructor(doc, { resolveTarget = () => null, onBack = () => {}, onNext = () => {}, onSkip = () => {} } = {}) {
    this._doc = doc;
    this._resolve = resolveTarget;
    this._handlers = { onBack, onNext, onSkip };
    this._walk = null;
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

  show(walkthrough) { this._walk = walkthrough; this.refresh(); }

  close() { this._walk = null; this._cardKey = null; this._hide(); }

  refresh() {
    const w = this._walk;
    if (!w) return;
    const { index, total, done } = w.progress();
    const step = w.current;
    // Rebuild the card only when its content changed: replacing the buttons between a mousedown and mouseup
    // swallows the click. Position is refreshed every time (the target may have moved).
    const key = JSON.stringify([w.title, index, total, done, step?.title, step?.body, step?.hint]);
    if (key === this._cardKey) { this._place(done || !step.target ? null : this._resolve(step.target)); return; }
    this._cardKey = key;
    this._card.textContent = '';
    this._card.appendChild(this._node('div', 'coach-kicker', `${w.title}  ·  ${done ? 'Complete' : `Step ${index + 1} of ${total}`}`));
    this._card.appendChild(this._node('div', 'coach-title', done ? 'Well done' : step.title));
    this._card.appendChild(this._node('div', 'coach-body', done ? w.summary : step.body));
    if (!done && step.hint) this._card.appendChild(this._node('div', 'coach-hint', step.hint));
    const dots = this._node('div', 'coach-dots');
    for (let i = 0; i < total; i += 1) dots.appendChild(this._node('span', i < index || done ? 'coach-dot done' : i === index ? 'coach-dot current' : 'coach-dot'));
    this._card.appendChild(dots);
    const actions = this._node('div', 'coach-actions');
    const back = this._button('Back', () => this._handlers.onBack());
    back.disabled = index === 0 && !done;
    actions.appendChild(back);
    if (!done) actions.appendChild(this._button('Next', () => this._handlers.onNext(), 'selected'));
    actions.appendChild(this._button(done ? 'Close' : 'Skip', () => this._handlers.onSkip()));
    this._card.appendChild(actions);
    this._place(done || !step.target ? null : this._resolve(step.target));
  }

  _place(rect) {
    const win = this._doc.defaultView;
    const vw = win ? win.innerWidth : 1280;
    const vh = win ? win.innerHeight : 800;
    this._card.style.display = 'block';
    this._card.style.width = `${CARD_WIDTH}px`;
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      this._ring.style.display = 'none';
      this._card.style.left = `${Math.max(0, vw - CARD_WIDTH - 16)}px`;
      this._card.style.top = `${Math.max(0, vh - 240)}px`;
      return;
    }
    this._ring.style.display = 'block';
    this._ring.style.left = `${rect.left - 3}px`;
    this._ring.style.top = `${rect.top - 3}px`;
    this._ring.style.width = `${rect.width + 6}px`;
    this._ring.style.height = `${rect.height + 6}px`;
    const below = rect.top + rect.height + GAP;
    this._card.style.left = `${Math.max(8, Math.min(rect.left, vw - CARD_WIDTH - 8))}px`;
    // Flip above the target when the card would run off the bottom.
    this._card.style.top = `${below + 220 > vh ? Math.max(8, rect.top - 220 - GAP) : below}px`;
  }
}
