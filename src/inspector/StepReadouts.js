// Per-step, per-qubit readouts (P(1), Bloch vector, linear entropy S_L) derived from a StepTrace.
// Dense traces answer for every step via getSnapshot; Ephemeral traces only for the current step.
// Same reduced single-qubit density matrix maths as Bloch.js / Purity.js, in one pass per qubit.

export class StepReadouts {
  constructor(stepTrace) {
    this._trace = stepTrace;
    this._memo = new Map();
  }

  get numQubits() { return this._trace.numQubits; }
  get stepCount() { return this._trace.scheduleLength + 1; }
  // True when readoutsAt(step) can answer for any step, not only the current one.
  get dense() { return this._trace.hasSnapshots(); }

  // {p1, bloch (x,y,z per qubit), entropy} for the state after `step` steps, or null when unavailable.
  readoutsAt(step) {
    if (!Number.isInteger(step) || step < 0 || step > this._trace.scheduleLength) return null;
    const hit = this._memo.get(step);
    if (hit) return hit;
    const state = this._stateAt(step);
    if (!state) return null;
    const out = computeReadouts(state.re, state.im, this._trace.numQubits);
    this._memo.set(step, out);
    return out;
  }

  current() { return this.readoutsAt(this._trace.step); }

  _stateAt(step) {
    if (this._trace.hasSnapshots()) return this._trace.getSnapshot(step);
    if (step !== this._trace.step) return null;
    const cs = this._trace.currentState;
    const size = cs.size();
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i += 1) { re[i] = cs.getRe(i); im[i] = cs.getIm(i); }
    return { re, im };
  }
}

function computeReadouts(re, im, n) {
  const size = re.length;
  const p1 = new Float64Array(n);
  const bloch = new Float64Array(3 * n);
  const entropy = new Float64Array(n);
  for (let q = 0; q < n; q += 1) {
    const bit = 1 << q;
    let rho00 = 0, rho11 = 0, re01 = 0, im01 = 0;
    for (let i = 0; i < size; i += 1) {
      const prob = re[i] * re[i] + im[i] * im[i];
      if (i & bit) { rho11 += prob; continue; }
      rho00 += prob;
      const j = i | bit;
      re01 += re[i] * re[j] + im[i] * im[j];
      im01 += im[i] * re[j] - re[i] * im[j];
    }
    p1[q] = rho11;
    bloch[3 * q] = 2 * re01;
    bloch[3 * q + 1] = -2 * im01;
    bloch[3 * q + 2] = rho00 - rho11;
    entropy[q] = 1 - (rho00 * rho00 + rho11 * rho11 + 2 * (re01 * re01 + im01 * im01));
  }
  return { p1, bloch, entropy };
}
