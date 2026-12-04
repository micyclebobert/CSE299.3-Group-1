// =============================================================================
// src/ui/details/purityWords.js
// -----------------------------------------------------------------------------
// The one definition of single-qubit mixedness wording and thresholds. For a row
// with Bloch vector r (reduced density matrix rho):
//   Bloch length  |r|
//   purity        gamma = Tr(rho^2) = (1 + |r|^2) / 2      in [0.5, 1]
//   linear entropy S_L  = 1 - gamma = (1 - |r|^2) / 2      in [0, 0.5]
// One classifier (on S_L) names the three regimes everywhere (badge, legend, Row
// card, captions): pure (S_L < PURE_MAX_SL), maximally entangled (S_L >=
// MAXIMAL_MIN_SL, i.e. |r| < ~0.045) and partly entangled in between.
// Pure text helpers; no DOM.
// =============================================================================

export const MAX_LINEAR_ENTROPY = 0.5;
export const PURE_MAX_SL = 1e-6;
export const MAXIMAL_MIN_SL = 0.499;
export const NOT_COMPUTED_TIP = 'not computed above 12 qubits — click to compute';

export function blochLength(v) { return Math.hypot(v.x, v.y, v.z); }
export function purityFromLength(r) { return (1 + r * r) / 2; }
export function linearEntropyFromLength(r) { return (1 - r * r) / 2; }

// 'pure' | 'partial' | 'maximal'
export function entanglementClass(sl) {
  if (!(sl >= PURE_MAX_SL)) return 'pure';
  return sl >= MAXIMAL_MIN_SL ? 'maximal' : 'partial';
}

export function purityWords(sl) {
  const kind = entanglementClass(sl);
  if (kind === 'pure') return 'pure, not entangled with the rest of the register';
  if (kind === 'maximal') return 'maximally entangled with the rest of the register';
  return 'partly entangled with the rest of the register';
}

// "q0 · |r| 0.71 · purity 0.75 · S_L 0.25"
export function purityCaption(row, r) {
  return `q${row} · |r| ${r.toFixed(2)} · purity γ ${purityFromLength(r).toFixed(2)} · S_L ${linearEntropyFromLength(r).toFixed(2)}`;
}

export const PURITY_DEFINITIONS = Object.freeze({
  length: 'Bloch length |r|: the length of the qubit\'s Bloch vector, 1 on the sphere surface and 0 at the centre.',
  purity: 'Purity γ = Tr(ρ²) = (1 + |r|²) / 2, from 1 (pure) down to 0.5 (maximally mixed).',
  entropy: 'Linear entropy S_L = 1 − γ = (1 − |r|²) / 2, from 0 (not entangled) up to 0.5 (maximally entangled).',
});
