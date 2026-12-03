// =============================================================================
// src/ui/AppControllerInspector.js
// -----------------------------------------------------------------------------
// Inspector/readout methods mixed into AppController.
// =============================================================================

const HEAVY_AUTO_QUBITS = 14;

export const appControllerInspector = {
  probabilities() { return this._inspector ? this._inspector.probabilities() : new Float64Array(0); },
  amplitudes() { return this._inspector ? this._inspector.amplitudes() : []; },
  ketLabels() { return this._inspector ? this._inspector.ketLabels() : []; },
  linearEntropy(q) { return this._inspector && this._inspector.purity ? this._inspector.purity.linearEntropy(q) : 0; },
  purityGamma(q) { return this._inspector && this._inspector.purity && typeof this._inspector.purity.gamma === 'function' ? this._inspector.purity.gamma(q) : 1; },
  // Computed once per (trace, step) and reused by notify() and draw().
  purityGammas() {
    const trace = this._stepTrace;
    const cache = this._purityCache;
    if (cache && cache.trace === trace && cache.step === (trace ? trace.step : 0)) return cache.value;
    const n = this.numQubits;
    const out = new Float64Array(n);
    if (this.heavyReadoutsEnabled()) for (let q = 0; q < n; q += 1) out[q] = this.linearEntropy(q);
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
  draw() {
    if (!this._currentCircuit || !this._renderCb) return;
    this._renderCb({
      circuit: this._currentCircuit,
      purity: this.purityGammas(),
      entropy: this.purityGammas(),
      gamma: this.gammas(),
      selectedCell: this.getSelectedCell(),
      currentVirtualColumn: this.getCurrentVirtualColumn(),
      breakpoints: this.getBreakpointColumns(),
      hoverCell: this._hoverCell,
      scale: this._viewScale,
      pointer: this._pointer ? { ...this._pointer } : { x: 0, y: 0 },
    });
  },
};
export { appControllerInspector as inspectorMethods };
export { appControllerInspector as AppControllerInspector };
