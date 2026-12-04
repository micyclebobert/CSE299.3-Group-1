// =============================================================================
// src/ui/controller/AppControllerTrace.js
// -----------------------------------------------------------------------------
// Read-only step-trace snapshots mixed into AppController.
// =============================================================================

export const AppControllerTrace = {
  getStepTrace() {
    if (!this._stepTrace) return null;
    const trace = this._stepTrace;
    const state = trace.currentState;
    const numQubits = state.numQubits();
    const size = state.size();
    // Copied immutable snapshot: consumers cannot observe later trace steps
    // through this reference, and the underlying buffers are private copies.
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i += 1) {
      re[i] = state.getRe(i);
      im[i] = state.getIm(i);
    }
    return Object.freeze({
      step: trace.step,
      scheduleLength: trace.scheduleLength,
      numQubits: trace.numQubits,
      currentState: Object.freeze({
        numQubits() { return numQubits; },
        size() { return size; },
        getRe(i) { return re[i]; },
        getIm(i) { return im[i]; },
        probability(i) { const r = re[i], ii = im[i]; return r * r + ii * ii; },
        probabilities() {
          const out = new Float64Array(size);
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; out[i] = r * r + ii * ii; }
          return out;
        },
        normSquared() {
          let sum = 0.0;
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; sum += r * r + ii * ii; }
          return sum;
        },
      }),
    });
  },
  getStateBoundary() {
    if (!this._stepTrace) {
      return { step: 0, totalSteps: 0, numQubits: this.numQubits, probabilities: new Float64Array(0) };
    }
    const state = this._stepTrace.currentState;
    return {
      step: this._stepTrace.step,
      totalSteps: this._stepTrace.scheduleLength,
      numQubits: this._stepTrace.numQubits,
      probabilities: state.probabilities(),
    };
  },
  getStateAtStep(step) {
    if (!this._stepTrace) return null;
    if (!Number.isInteger(step) || step < 0) return null;
    const priorStep = this._stepTrace.step;
    try {
      this._stepTrace.seek(step);
      const state = this._stepTrace.currentState;
      const numQubits = state.numQubits();
      const size = state.size();
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      for (let i = 0; i < size; i += 1) {
        re[i] = state.getRe(i);
        im[i] = state.getIm(i);
      }
      return {
        numQubits() { return numQubits; },
        size() { return size; },
        getRe(i) { return re[i]; },
        getIm(i) { return im[i]; },
        probability(i) { const r = re[i], ii = im[i]; return r * r + ii * ii; },
        probabilities() {
          const out = new Float64Array(size);
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; out[i] = r * r + ii * ii; }
          return out;
        },
        normSquared() {
          let sum = 0.0;
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; sum += r * r + ii * ii; }
          return sum;
        },
      };
    } finally {
      this._stepTrace.seek(priorStep);
    }
  },
};
