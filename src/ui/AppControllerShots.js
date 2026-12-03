// =============================================================================
// src/ui/AppControllerShots.js
// -----------------------------------------------------------------------------
// Shot sampling methods mixed into AppController.
// =============================================================================

import { StateVector } from '../core/StateVector.js';
import { sampleHistogram } from '../measurement/measurement.js';

export const appControllerShots = {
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
  _sampleShotsUncached(trace) {
    const state = new StateVector(trace.numQubits);
    const size = trace.size;
    const re = state.getRawRe();
    const im = state.getRawIm();
    for (let i = 0; i < size; i += 1) {
      re[i] = trace.currentState.getRe(i);
      im[i] = trace.currentState.getIm(i);
    }
    return sampleHistogram(state, this._shots);
  },
};
export { appControllerShots as shotsMethods };
export { appControllerShots as AppControllerShots };
