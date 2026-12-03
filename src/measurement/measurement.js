// =============================================================================
// src/measurement/measurement.js
// -----------------------------------------------------------------------------
// Member 4 — Non-unitary measurement module.
//
// Measurement is a module in measurement/, NEVER a gate in gates/. It performs
// single-shot Born-rule collapse and repeated-shot histogram sampling.
//
// Layering: imports core/ and circuit/ only. DOM-free.
// =============================================================================

import { StateVector } from '../core/StateVector.js';

function totalNorm(probs) {
  let total = 0.0;
  for (let i = 0; i < probs.length; i++) total += probs[i];
  if (!(total > 0) || !Number.isFinite(total)) {
    throw new Error(`Cannot measure a state with norm^2 ${total} (must be positive and finite)`);
  }
  return total;
}

/**
 * Draw a single basis index i according to Born probabilities
 * P(i) = re[i]^2 + im[i]^2, then collapse the state vector in place:
 *   re[i] = 1.0, im[i] = 0.0, all other entries 0.0.
 *
 * Unnormalized states are sampled proportionally to their norm; a zero or
 * non-finite norm throws. `rng` is any () => [0, 1) source (seedable in tests).
 *
 * @param {StateVector} state
 * @param {() => number} [rng]
 * @returns {number} the collapsed basis index
 */
export function collapse(state, rng = Math.random) {
  if (!(state instanceof StateVector)) {
    throw new TypeError('collapse expects a StateVector instance');
  }
  const probs = state.probabilities();
  const size = probs.length;
  const total = totalNorm(probs);

  // Inverse transform sampling.
  const r = rng() * total;
  let acc = 0.0;
  let chosen = size - 1;
  for (let i = 0; i < size; i++) {
    acc += probs[i];
    if (r < acc) {
      chosen = i;
      break;
    }
  }

  const re = state.getRawRe();
  const im = state.getRawIm();
  for (let i = 0; i < size; i++) {
    if (i === chosen) {
      re[i] = 1.0;
      im[i] = 0.0;
    } else {
      re[i] = 0.0;
      im[i] = 0.0;
    }
  }
  return chosen;
}

/**
 * Repeated-shot histogram sampling. Builds the cumulative distribution once
 * (the input state is never modified), then draws S independent samples from
 * the pre-collapse distribution. Zero or non-finite norm throws.
 *
 * @param {StateVector} state
 * @param {number} shots
 * @param {() => number} [rng]
 * @returns {Map<number, number>} basis index -> count
 */
export function sampleHistogram(state, shots, rng = Math.random) {
  if (!(state instanceof StateVector)) {
    throw new TypeError('sampleHistogram expects a StateVector instance');
  }
  if (!Number.isInteger(shots) || shots < 1) {
    throw new TypeError('shots must be a positive integer');
  }
  const probs = state.probabilities();
  const size = probs.length;
  const hist = new Map();

  // Build cumulative distribution for sampling.
  const cdf = new Float64Array(size);
  let acc = 0.0;
  for (let i = 0; i < size; i++) {
    acc += probs[i];
    cdf[i] = acc;
  }

  const total = totalNorm(probs);
  for (let s = 0; s < shots; s++) {
    const r = rng() * total;
    // First index with r < cdf[i] (binary search keeps large registers tractable).
    let lo = 0;
    let hi = size - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (r < cdf[mid]) hi = mid; else lo = mid + 1;
    }
    const chosen = lo;
    hist.set(chosen, (hist.get(chosen) || 0) + 1);
  }
  return hist;
}

export const measurement = Object.freeze({
  collapse,
  sampleHistogram,
});
