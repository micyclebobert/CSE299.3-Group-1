// =============================================================================
// src/ui/controller/AppControllerRibbon.js
// -----------------------------------------------------------------------------
// State ribbon methods mixed into AppController: the display mode (off |
// probabilities | bloch) and the per-column "state after this column" readouts.
// Needs per-step data (Inspector leaf + Dense trace); hidden with a status
// message otherwise.
// =============================================================================

import { ribbonModes } from '../../canvas/ribbonItems.js';

const UNAVAILABLE = 'State ribbon needs per-step data (Inspector and a Dense trace of at most 12 qubits); hidden.';

export const AppControllerRibbon = {
  getRibbonMode() { return this._ribbonMode ?? 'off'; },
  setRibbonMode(mode) {
    if (!ribbonModes.includes(mode)) return false;
    this._ribbonMode = mode;
    return true;
  },
  // True when readouts can be answered for every step, not only the current one.
  ribbonAvailable() {
    const readouts = this._inspector ? this._inspector.readouts : null;
    return Boolean(readouts && readouts.dense && this.heavyReadoutsEnabled());
  },
  cycleRibbonMode() {
    const next = ribbonModes[(ribbonModes.indexOf(this.getRibbonMode()) + 1) % ribbonModes.length];
    this.setRibbonMode(next);
    if (next !== 'off' && !this.ribbonAvailable()) this._status(UNAVAILABLE);
    else this._status(`State ribbon: ${next}.`);
    this.notify();
    return next;
  },
  // {mode, cells} with cells[c] = readouts after column c, or null (off or unavailable). Cached per trace.
  getRibbon() {
    const mode = this.getRibbonMode();
    if (mode === 'off' || !this._currentCircuit || !this.ribbonAvailable()) return null;
    const cache = this._ribbonCache;
    if (!cache || cache.trace !== this._stepTrace) {
      const cells = this._currentCircuit.columns.map((_, c) => this.readoutsAt(this.stepAfterColumn(c)));
      this._ribbonCache = { trace: this._stepTrace, cells };
    }
    return { mode, cells: this._ribbonCache.cells };
  },
};
