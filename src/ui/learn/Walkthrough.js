// =============================================================================
// src/ui/learn/Walkthrough.js
// -----------------------------------------------------------------------------
// Pure step engine. A definition is { id, title, description, summary, steps }
// with steps { title, body, target, hint, check(ctx) -> boolean, show?(app, ui),
// final? }. notify(ctx) records whether the current step's check passes
// (`passed`); the UI enables Next only then. next() moves on, skipStep() is the
// explicit "Skip this step", back() goes back, skip() dismisses. Progress { index, done } persists per walkthrough id in the
// injected storage (best-effort). `target` is a CSS selector or "canvas:<id>".
// =============================================================================

import { STORAGE_KEYS } from '../shell/_storageKeys.js';

const KEY = STORAGE_KEYS.walkthroughPrefix;

function load(storage, id, total) {
  try {
    const parsed = JSON.parse(storage.getItem(KEY + id));
    if (parsed && Number.isInteger(parsed.index) && parsed.index >= 0 && parsed.index <= total) return { index: parsed.index, done: parsed.done === true || parsed.index === total };
  } catch { /* missing or corrupt progress restarts the walkthrough */ }
  return { index: 0, done: false };
}

export class Walkthrough {
  constructor(def, { storage = null } = {}) {
    if (!def || !Array.isArray(def.steps) || def.steps.length === 0) throw new TypeError('Walkthrough needs at least one step');
    this._def = def;
    this._storage = storage;
    const saved = storage ? load(storage, def.id, def.steps.length) : { index: 0, done: false };
    this._index = saved.index;
    this._done = saved.done;
    this._passed = false;
  }

  // True when the current step's check passed at the last notify().
  get passed() { return this._passed; }

  get id() { return this._def.id; }

  get title() { return this._def.title; }

  get description() { return this._def.description ?? ''; }

  get summary() { return this._def.summary ?? ''; }

  get steps() { return this._def.steps; }

  get index() { return this._index; }

  get done() { return this._done; }

  get current() { return this._done ? null : this._def.steps[this._index]; }

  progress() { return { index: this._index, total: this._def.steps.length, done: this._done }; }

  _save() {
    if (!this._storage) return;
    try { this._storage.setItem(KEY + this.id, JSON.stringify({ index: this._index, done: this._done })); } catch { /* best-effort */ }
  }

  _go(index, done = false) {
    this._index = index;
    this._done = done;
    this._passed = false;
    this._save();
  }

  // Evaluates the current step's check; returns whether it passed (the walkthrough does not advance by itself).
  notify(ctx) {
    const step = this.current;
    if (!step) return false;
    let passed = false;
    try { passed = step.check(ctx) === true; } catch { passed = false; }
    this._passed = passed;
    return passed;
  }

  // Moves past the current step without its check having passed.
  skipStep() { return this.next(); }

  next() {
    if (this._done) return false;
    const last = this._index + 1 >= this._def.steps.length;
    this._go(last ? this._def.steps.length : this._index + 1, last);
    return true;
  }

  back() {
    if (this._done) { this._go(this._def.steps.length - 1); return true; }
    if (this._index === 0) return false;
    this._go(this._index - 1);
    return true;
  }

  // Dismisses the walkthrough: the next start begins at the saved step again.
  skip() { this._save(); }

  restart() { this._go(0); }

  // Starting a finished walkthrough replays it from the first step.
  begin() { if (this._done) this._go(0); }
}
