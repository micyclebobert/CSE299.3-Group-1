// =============================================================================
// src/ui/controller/AppControllerShots.js
// -----------------------------------------------------------------------------
// Shot sampling methods mixed into AppController.
// =============================================================================

import { StateVector } from '../../core/StateVector.js';
import { sampleHistogram, collapse } from '../../measurement/_measurement.js';
import { ketLabel } from '../details/ketLabel.js';

const MEASURE_LOG_MAX = 10;

export const AppControllerShots = {
  MAX_SHOTS: 100000,
  setShots(shots) {
    const value = Number(shots);
    if (!Number.isFinite(value) || value < 1 || !Number.isInteger(value)) { this._status(`Invalid shots value ${shots}. Keeping ${this._shots}.`); return; }
    if (value > this.MAX_SHOTS) {
      this._status(`Shots value ${value} exceeds upper bound ${this.MAX_SHOTS}. Keeping ${this._shots}.`);
      return;
    }
    this._shots = value;
    this._shotCache = null;
    this.notify();
  },
  getSampleEpoch() { return this._sampleEpoch ?? 0; },
  // Explicit Sample click: draw fresh samples at the current debugger step, even for an unchanged
  // (circuit, step, shots). The step is left where it is.
  resample() {
    this._sampleEpoch = (this._sampleEpoch ?? 0) + 1;
    this._shotCache = null;
    this.notify();
  },
  // Samples are cached per (trace, step, shots) so re-rendering a tab does not resample.
  sampleShots() {
    if (!this._stepTrace) return null;
    const trace = this._stepTrace;
    const c = this._shotCache;
    if (c && c.trace === trace && c.step === trace.step && c.shots === this._shots) return c.hist;
    const hist = this._sampleShotsUncached(trace);
    this._shotCache = { trace, step: trace.step, shots: this._shots, hist };
    return hist;
  },
  _cloneCurrentState(trace) {
    const state = new StateVector(trace.numQubits);
    const size = trace.size;
    const re = state.getRawRe();
    const im = state.getRawIm();
    for (let i = 0; i < size; i += 1) {
      re[i] = trace.currentState.getRe(i);
      im[i] = trace.currentState.getIm(i);
    }
    return state;
  },
  _sampleShotsUncached(trace) {
    return sampleHistogram(this._cloneCurrentState(trace), this._shots);
  },
  // One projective measurement at the current step. The collapse happens on a clone, so the trace
  // state shown elsewhere is untouched. The last MEASURE_LOG_MAX outcomes are kept (newest first)
  // for the current trace only.
  measureOnce() {
    const trace = this._stepTrace;
    if (!trace) return null;
    if (this._measureTrace !== trace) { this._measureTrace = trace; this._measureLog = []; }
    const index = collapse(this._cloneCurrentState(trace));
    const entry = { index, step: trace.step, label: ketLabel(index, trace.numQubits) };
    this._measureLog = [entry, ...this._measureLog].slice(0, MEASURE_LOG_MAX);
    this.notify();
    return entry;
  },
  getMeasureLog() { return this._measureTrace && this._measureTrace === this._stepTrace ? this._measureLog : []; },
};
