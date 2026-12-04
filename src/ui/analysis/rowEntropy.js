// =============================================================================
// src/ui/analysis/rowEntropy.js
// -----------------------------------------------------------------------------
// Reduced single-row quantities straight from raw state buffers (re[], im[]):
// P(row = 1) and the linear entropy S_L = (1 - |r|^2) / 2 in [0, 0.5] of the
// row's reduced density matrix (see details/purityWords.js). Row q is bit q of
// the basis index. Pure; O(2^n) per row.
// =============================================================================

export function rowReduced(re, im, numQubits, row) {
  const dim = 1 << numQubits;
  const mask = 1 << row;
  let p0 = 0;
  let p1 = 0;
  let cr = 0;
  let ci = 0;
  for (let i = 0; i < dim; i += 1) {
    if (i & mask) { p1 += re[i] * re[i] + im[i] * im[i]; continue; }
    const j = i | mask;
    p0 += re[i] * re[i] + im[i] * im[i];
    cr += re[i] * re[j] + im[i] * im[j]; // rho01 = sum a0 * conj(a1)
    ci += im[i] * re[j] - re[i] * im[j];
  }
  const d = p0 - p1;
  const r2 = 4 * (cr * cr + ci * ci) + d * d;
  return { p1, sl: Math.max(0, (1 - r2) / 2) };
}

export function rowLinearEntropy(re, im, numQubits, row) {
  return rowReduced(re, im, numQubits, row).sl;
}

export const rowEntropy = Object.freeze({
  rowReduced,
  rowLinearEntropy,
});
