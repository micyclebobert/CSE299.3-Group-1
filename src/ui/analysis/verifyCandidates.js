// =============================================================================
// src/ui/analysis/verifyCandidates.js
// -----------------------------------------------------------------------------
// Ranks textbook states by overlap |<expected|state>|^2 with a state vector.
// `analytic` is the injected table of closed forms (bellState, ghzState,
// qftState). Pure; invalid candidates are skipped.
// =============================================================================

import { ketLabel } from '../details/ketLabel.js';

const MAX_QFT_QUBITS = 8;

export function overlap(a, b) {
  let cr = 0;
  let ci = 0;
  for (let i = 0; i < a.re.length; i += 1) {
    cr += a.re[i] * b.re[i] + a.im[i] * b.im[i];
    ci += a.re[i] * b.im[i] - a.im[i] * b.re[i];
  }
  return cr * cr + ci * ci;
}

function candidates(n, analytic) {
  const out = [];
  const add = (name, make) => { try { const s = make(); if (s && s.re.length === 1 << n) out.push({ name, state: s }); } catch { /* not defined for this size */ } };
  if (n === 2) add('the Bell state Φ+', () => analytic.bellState());
  if (n >= 3) add(`the ${n}-qubit GHZ state`, () => analytic.ghzState(n));
  if (n <= MAX_QFT_QUBITS) {
    add('the uniform superposition (QFT of |0⟩)', () => analytic.qftState(n, 0));
    for (let k = 1; k < 1 << n; k += 1) add(`the QFT of ${ketLabel(k, n)}`, () => analytic.qftState(n, k));
  }
  return out;
}

// Highest overlap first; entries carry the expected `state` (or the `basis` index). Computational basis states are checked directly.
export function verifyCandidates(re, im, n, analytic) {
  const state = { re, im };
  const ranked = candidates(n, analytic).map((c) => ({ name: c.name, fidelity: overlap(c.state, state), state: c.state }));
  for (let k = 0; k < re.length; k += 1) {
    const p = re[k] * re[k] + im[k] * im[k];
    if (p > 0.5) ranked.push({ name: `the basis state ${ketLabel(k, n)}`, fidelity: p, basis: k });
  }
  return ranked.sort((a, b) => b.fidelity - a.fidelity);
}
