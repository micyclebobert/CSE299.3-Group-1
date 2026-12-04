// =============================================================================
// src/ui/panel/blochCellSize.js
// -----------------------------------------------------------------------------
// Pure sizing rule for the Bloch grid spheres: one sphere row should fit the
// panel body (minus legend and caption) between a floor and a ceiling. An
// unknown height (0 / not measured) keeps the classic default. No DOM.
// =============================================================================

export const BLOCH_SIZE_DEFAULT = 168;
export const BLOCH_SIZE_MIN = 112;
export const BLOCH_SIZE_MAX = 220;
const CAPTION_HEIGHT = 40;

export function blochCellSize(hostHeight, legendHeight = 0) {
  if (!(hostHeight > 0)) return BLOCH_SIZE_DEFAULT;
  const available = Math.floor(hostHeight - legendHeight - CAPTION_HEIGHT);
  return Math.max(BLOCH_SIZE_MIN, Math.min(BLOCH_SIZE_MAX, available));
}
