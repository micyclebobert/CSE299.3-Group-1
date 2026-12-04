// =============================================================================
// src/ui/details/basisCard.js
// -----------------------------------------------------------------------------
// Pure card model for a basis state picked in the State panel: its ket, the bit
// each row holds, and its amplitude / phase / probability at the current step.
// `state` is the step state (numQubits(), size(), getRe(), getIm(), probability()).
// =============================================================================

import { ketLabel } from './ketLabel.js';
import { formatComplex, formatPhase } from './formatComplex.js';
import { percent } from './columnCard.js';

export function basisCardModel(index, state, numQubits) {
  const title = ketLabel(index, numQubits);
  const bits = [];
  for (let row = 0; row < numQubits; row += 1) bits.push({ row, value: Math.floor(index / 2 ** row) % 2 });
  if (!state || index >= state.size()) return { title, index, bits, available: false };
  const re = state.getRe(index);
  const im = state.getIm(index);
  const prob = state.probability(index);
  return {
    title, index, bits, available: true,
    amplitude: formatComplex({ re, im }),
    magnitude: Math.hypot(re, im),
    phase: prob > 1e-9 ? formatPhase(Math.atan2(im, re)) : '—',
    probability: percent(prob),
  };
}

export const basisCard = Object.freeze({
  basisCardModel,
});
