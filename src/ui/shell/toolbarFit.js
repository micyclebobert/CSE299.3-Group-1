// =============================================================================
// src/ui/shell/toolbarFit.js
// -----------------------------------------------------------------------------
// Pure rule behind the editor toolbar's "More" overflow: given the natural
// widths of the collapsible items (in priority order, first = most important)
// and the room they may use, how many leading items stay in the toolbar? The
// rest move into the overflow menu. When anything overflows, the "More" button
// itself needs `moreWidth` of the room. No DOM.
// =============================================================================

function countFitting(widths, room, gap) {
  let used = 0;
  let count = 0;
  for (const width of widths) {
    const next = used + width + (count > 0 ? gap : 0);
    if (next > room) break;
    used = next;
    count += 1;
  }
  return count;
}

export function toolbarFit(widths, available, { moreWidth = 0, gap = 0 } = {}) {
  if (countFitting(widths, available, gap) === widths.length) return widths.length;
  return countFitting(widths, available - moreWidth - gap, gap);
}
