// =============================================================================
// src/canvas/basisBitFlags.js
// -----------------------------------------------------------------------------
// Which rows hold a 1 in a basis-state index: row q is bit q of the index, so
// index 5 on 3 rows marks rows 0 and 2. Pure. A null/invalid index marks none.
// =============================================================================

export function basisBitFlags(index, rows) {
  const flags = new Array(rows).fill(false);
  if (!Number.isInteger(index) || index < 0 || index >= 2 ** rows) return flags;
  for (let q = 0; q < rows; q += 1) flags[q] = Math.floor(index / 2 ** q) % 2 === 1;
  return flags;
}
