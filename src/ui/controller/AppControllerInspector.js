// =============================================================================
// src/ui/controller/AppControllerInspector.js
// -----------------------------------------------------------------------------
// Inspector/readout methods mixed into AppController.
// =============================================================================

import { getGate } from '../../circuit/_GateRegistry.js';
import { rowRotation } from '../panel/_blochRotation.js';
import { blochTrail } from '../panel/blochTrail.js';

// Per-qubit readouts are automatic up to 12 qubits (spec); above that they wait for a click.
const HEAVY_AUTO_QUBITS = 12;

export const AppControllerInspector = {
  probabilities() { return this._inspector ? this._inspector.probabilities() : new Float64Array(0); },
  amplitudes() { return this._inspector ? this._inspector.amplitudes() : []; },
  ketLabels() { return this._inspector ? this._inspector.ketLabels() : []; },
  linearEntropy(q) { return this._inspector && this._inspector.purity ? this._inspector.purity.linearEntropy(q) : 0; },
  purityGamma(q) { return this._inspector && this._inspector.purity && typeof this._inspector.purity.gamma === 'function' ? this._inspector.purity.gamma(q) : 1; },
  // Per-row S_L (null when not computed). Computed once per (trace, step) and reused by notify() and draw().
  purityGammas() {
    const trace = this._stepTrace;
    const cache = this._purityCache;
    if (cache && cache.trace === trace && cache.step === (trace ? trace.step : 0)) return cache.value;
    const n = this.numQubits;
    // null = "not computed" (above the dense limit, until requested); never a zero array that reads as "not entangled".
    let out = null;
    if (this.heavyReadoutsEnabled()) { out = new Float64Array(n); for (let q = 0; q < n; q += 1) out[q] = this.linearEntropy(q); }
    this._purityCache = { trace, step: trace ? trace.step : 0, value: out };
    return out;
  },
  gammas() {
    const n = this.numQubits;
    const out = new Float64Array(n);
    for (let q = 0; q < n; q += 1) out[q] = this.purityGamma(q);
    return out;
  },
  // Per-qubit readouts cost O(n * 2^n): automatic up to 14 qubits, on demand for 15-20.
  heavyReadoutsEnabled() { return this.numQubits <= HEAVY_AUTO_QUBITS || this._heavyReadouts === true; },
  // True when an inspector exists but per-row readouts are not computed yet (above the dense limit).
  readoutsDeferred() { return Boolean(this._inspector) && !this.heavyReadoutsEnabled(); },
  enableHeavyReadouts() { this._heavyReadouts = true; this._purityCache = null; this.notify(); },
  densityMatrix(q) {
    const idle = { rho00: 1, rho11: 0, re01: 0, im01: 0 };
    if (!this._inspector || typeof this._inspector.densityMatrix !== 'function' || !this.heavyReadoutsEnabled()) return idle;
    return this._inspector.densityMatrix(q);
  },
  bloch(q) { return this._inspector ? this._inspector.bloch.vector(q) : { x: 0, y: 0, z: 0 }; },
  topAmplitudes(k = 16) {
    if (!this._inspector || typeof this._inspector.topAmplitudes !== 'function') return null;
    return this._inspector.topAmplitudes(k);
  },
  // Per-row readouts ({p1, bloch, entropy}) after `step` steps (default: the current step); null when the
  // inspector leaf is absent, readouts are deferred (large circuits) or the step is not available.
  readoutsAt(step = this._stepTrace ? this._stepTrace.step : 0) {
    if (!this._inspector || !this._inspector.readouts || !this.heavyReadoutsEnabled()) return null;
    return this._inspector.readouts.readoutsAt(step);
  },
  currentReadouts() { return this.readoutsAt(); },
  // Recent path of row q's Bloch vector up to the current step (segments for the Bloch painters).
  // [] when readouts are unavailable (no inspector, deferred, or earlier steps not stored).
  blochTrail(q, step = this.getCurrentStep()) {
    if (!Number.isInteger(q) || q < 0 || q >= this.numQubits) return [];
    if (!Number.isInteger(step) || step < 0 || step > this.getTotalSteps()) return [];
    const schedule = this._schedule ?? [];
    const vectorAt = (s) => {
      const r = this.readoutsAt(s);
      return r ? { x: r.bloch[3 * q], y: r.bloch[3 * q + 1], z: r.bloch[3 * q + 2] } : null;
    };
    const rotationAt = (s) => (schedule[s - 1] ? rowRotation(schedule[s - 1].instructions, q, getGate) : null);
    return blochTrail({ step, vectorAt, rotationAt });
  },
  // Basis state picked in the State panel: its 1-bits are marked on the canvas rows and a Details card shows it.
  getHighlightBasis() {
    const i = this._highlightBasis;
    return Number.isInteger(i) && this._currentCircuit && i >= 0 && i < 2 ** this._currentCircuit.numQubits ? i : null;
  },
  setHighlightBasis(index) {
    this._highlightBasis = Number.isInteger(index) ? index : null;
    if (this.getHighlightBasis() !== null) { this._selectedColumn = null; this._selectedRow = null; this._multi = null; }
    this.draw();
    this._emitChange();
  },
  draw() {
    if (!this._currentCircuit || !this._renderCbs.length) return;
    const gammas = this.purityGammas();
    const payload = {
      circuit: this._currentCircuit,
      purity: gammas,
      entropy: gammas,
      readouts: this.currentReadouts(),
      readoutsDeferred: this.readoutsDeferred(),
      selectedCell: this.getSelectedCell(),
      currentVirtualColumn: this.getCurrentVirtualColumn(),
      breakpoints: this.getBreakpointColumns(),
      hoverCell: this._hoverCell,
      highlightBasis: this.getHighlightBasis(),
      ...this.selectionPayload(),
      ...this.playheadPayload(),
      scale: this._viewScale,
      pointer: this._pointer ? { ...this._pointer } : { x: 0, y: 0 },
    };
    for (const cb of this._renderCbs) cb(payload);
  },
};
