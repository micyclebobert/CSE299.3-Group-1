// =============================================================================
// src/ui/details/_rowCard.js
// -----------------------------------------------------------------------------
import { purityWords, blochLength } from './purityWords.js';

// Pure card model for one qubit row: P(0)/P(1), Bloch vector and the purity in
// plain words. readouts = { p1[], bloch[3n], entropy[] } as produced per step by
// the injected inspector provider; null when it is unavailable. trail = Bloch
// trail segments for this row (see panel/blochTrail.js), carried through so the
// sphere can draw the recent path; omitted from the model when unavailable.
// =============================================================================

export function rowCardModel(row, readouts, trail = []) {
  const title = `q${row}`;
  if (!readouts || row < 0 || row >= readouts.p1.length) return { title, available: false };
  const bloch = { x: readouts.bloch[3 * row], y: readouts.bloch[3 * row + 1], z: readouts.bloch[3 * row + 2] };
  const length = blochLength(bloch);
  const p1 = readouts.p1[row];
  return {
    title, available: true, bloch, length, p0: 1 - p1, p1,
    entropy: readouts.entropy[row], purity: purityWords(readouts.entropy[row]), trail,
  };
}

