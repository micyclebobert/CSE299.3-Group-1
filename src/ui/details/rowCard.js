// =============================================================================
// src/ui/details/rowCard.js
// -----------------------------------------------------------------------------
// Pure card model for one qubit row: P(0)/P(1), Bloch vector and the purity in
// plain words. readouts = { p1[], bloch[3n], entropy[] } as produced per step by
// the injected inspector provider; null when it is unavailable.
// =============================================================================

export function purityWords(length) {
  if (length > 0.99) return 'pure, not entangled with the rest of the register';
  if (length < 0.05) return 'maximally entangled with the rest of the register';
  return 'partly entangled with the rest of the register';
}

export function rowCardModel(row, readouts) {
  const title = `Row ${row}`;
  if (!readouts || row < 0 || row >= readouts.p1.length) return { title, available: false };
  const bloch = { x: readouts.bloch[3 * row], y: readouts.bloch[3 * row + 1], z: readouts.bloch[3 * row + 2] };
  const length = Math.hypot(bloch.x, bloch.y, bloch.z);
  const p1 = readouts.p1[row];
  return {
    title, available: true, bloch, length, p0: 1 - p1, p1,
    entropy: readouts.entropy[row], purity: purityWords(length),
  };
}
