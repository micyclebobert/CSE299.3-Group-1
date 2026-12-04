import { Purity } from './Purity.js';
import { Bloch } from './Bloch.js';
import { Histogram } from './Histogram.js';
import { StepReadouts } from './StepReadouts.js';

export class Inspector {
  constructor(stepTrace) {
    this._stepTrace = stepTrace;
    this.purity = new Purity(stepTrace);
    this.bloch = new Bloch(stepTrace);
    this.histogram = new Histogram(stepTrace);
    this.readouts = new StepReadouts(stepTrace);
  }
  amplitudes() {
    const cs = this._stepTrace.currentState;
    const size = cs.size();
    const out = [];
    for (let i = 0; i < size; i++) {
      out.push({ index: i, re: cs.getRe(i), im: cs.getIm(i), prob: cs.probability(i) });
    }
    return out;
  }
  // Reduced single-qubit density matrix of qubit q (little-endian index bit q).
  densityMatrix(q) {
    const cs = this._stepTrace.currentState;
    const size = cs.size();
    const bit = 1 << q;
    let rho00 = 0, rho11 = 0, re01 = 0, im01 = 0;
    for (let i = 0; i < size; i++) {
      const prob = cs.getRe(i) * cs.getRe(i) + cs.getIm(i) * cs.getIm(i);
      if (i & bit) rho11 += prob; else rho00 += prob;
      if (!(i & bit)) {
        const j = i | bit;
        re01 += cs.getRe(i) * cs.getRe(j) + cs.getIm(i) * cs.getIm(j);
        im01 += cs.getIm(i) * cs.getRe(j) - cs.getRe(i) * cs.getIm(j);
      }
    }
    return { rho00, rho11, re01, im01 };
  }
  // The k most probable basis states (ties by index) without materialising all 2^n entries.
  topAmplitudes(k = 16) {
    const cs = this._stepTrace.currentState;
    const size = cs.size();
    const n = cs.numQubits();
    const best = [];
    let total = 0;
    for (let i = 0; i < size; i++) {
      const p = cs.probability(i);
      if (p <= 1e-12) continue;
      total += 1;
      if (k <= 0) continue;
      if (best.length === k && p <= best[k - 1].prob) continue;
      let at = best.length;
      while (at > 0 && best[at - 1].prob < p) at -= 1;
      best.splice(at, 0, { index: i, prob: p });
      if (best.length > k) best.pop();
    }
    const entries = best.map(({ index, prob }) => ({
      index, prob, re: cs.getRe(index), im: cs.getIm(index), label: '|' + index.toString(2).padStart(n, '0') + '>',
    }));
    return { entries, total, size };
  }
  probabilities() {
    return this._stepTrace.currentState.probabilities();
  }
  ketLabels() {
    const n = this._stepTrace.currentState.numQubits();
    const size = 1 << n;
    const labels = [];
    for (let i = 0; i < size; i++) {
      labels.push('|' + i.toString(2).padStart(n, '0') + '>');
    }
    return labels;
  }
}
