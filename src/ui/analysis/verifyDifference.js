// =============================================================================
// src/ui/analysis/verifyDifference.js
// -----------------------------------------------------------------------------
// Why a state differs from its nearest reference state: probability mismatches
// per basis state, phase-only differences, and rows whose P(1) or entanglement
// (linear entropy S_L) differ. Returns words plus the rows to highlight. Pure.
// =============================================================================

import { ketLabel } from '../details/ketLabel.js';
import { entanglementClass } from '../details/purityWords.js';
import { rowReduced } from './rowEntropy.js';

const TV_EPS = 1e-6;
const ROW_EPS = 0.01;
const MAX_ROWS = 12;
const MAX_LISTED = 2;

const pct = (p) => `${(p * 100).toFixed(1)}%`;
const probs = (s) => Array.from(s.re, (r, i) => r * r + s.im[i] * s.im[i]);

// The expected state of a ranked candidate (basis candidates carry only their index).
export function expectedState(candidate, size) {
  if (candidate.state) return candidate.state;
  const re = new Float64Array(size);
  re[candidate.basis] = 1;
  return { re, im: new Float64Array(size) };
}

export function explainDifference(actual, expected, numQubits) {
  const p = probs(actual);
  const q = probs(expected);
  const diffs = p.map((v, i) => ({ i, d: Math.abs(v - q[i]) })).filter((x) => x.d > TV_EPS).sort((a, b) => b.d - a.d);
  const sentences = [];
  if (!diffs.length) sentences.push('the measurement probabilities are identical; only the relative phases between amplitudes differ');
  else {
    const shown = diffs.slice(0, MAX_LISTED).map(({ i }) => `${ketLabel(i, numQubits)} has ${pct(p[i])} here but ${pct(q[i])} in the reference`);
    sentences.push(`probabilities differ: ${shown.join('; ')}${diffs.length > MAX_LISTED ? ` (and ${diffs.length - MAX_LISTED} more states)` : ''}`);
  }
  const rows = [];
  if (numQubits <= MAX_ROWS) {
    for (let r = 0; r < numQubits; r += 1) {
      const a = rowReduced(actual.re, actual.im, numQubits, r);
      const b = rowReduced(expected.re, expected.im, numQubits, r);
      const entDiffers = (entanglementClass(a.sl) === 'pure') !== (entanglementClass(b.sl) === 'pure') || Math.abs(a.sl - b.sl) > ROW_EPS;
      if (Math.abs(a.p1 - b.p1) > ROW_EPS || entDiffers) rows.push(r);
    }
  }
  if (rows.length) sentences.push(`rows ${rows.map((r) => `q${r}`).join(', ')} differ in P(1) or entanglement`);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  return { text: `${sentences.map(cap).join('. ')}.`, rows };
}

export const verifyDifference = Object.freeze({
  expectedState,
  explainDifference,
});
