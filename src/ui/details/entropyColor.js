// =============================================================================
// src/ui/details/entropyColor.js
// -----------------------------------------------------------------------------
// Maps a linear entropy S_L in [0, 0.5] to a green (pure) -> amber (entangled)
// colour for Bloch arrows. Pure; no DOM.
// =============================================================================

export function entropyColor(sL) {
  const t = Math.min(1, Math.max(0, sL / 0.5));
  const r = Math.round(215 * t);
  const g = Math.round(230 - 44 * t);
  const b = Math.round(164 - 39 * t);
  return `rgb(${r},${g},${b})`;
}
