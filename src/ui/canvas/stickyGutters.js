// =============================================================================
// src/ui/canvas/stickyGutters.js
// -----------------------------------------------------------------------------
// The editor canvas scrolls inside .editor-scroll, but the row labels (left) and the
// row-end readouts (right) stay pinned to the visible edges. This module computes the
// horizontal pixel shift of each gutter from the scroller's viewport. Pure maths plus
// one DOM read (viewportOf); the canvas, drawing and hit-testing all use the same numbers.
// =============================================================================

// Visible x-range of the canvas in its own CSS pixels, or null when it is not in a scroller.
export function viewportOf(canvas) {
  const scroller = canvas && canvas.parentElement;
  if (!scroller || !(scroller.clientWidth > 0)) return null;
  const left = Math.max(0, scroller.scrollLeft - (canvas.offsetLeft || 0));
  return { left, right: left + scroller.clientWidth };
}

// labelDx >= 0 moves the label gutter right; readoutDx <= 0 moves the readout gutter left.
// readoutLeft is the natural x of the readout gutter; widths are in the same (scaled) pixels.
export function stickyOffsets(view, { labelWidth, readoutLeft, readoutWidth }) {
  if (!view) return { labelDx: 0, readoutDx: 0 };
  const labelDx = Math.max(0, view.left);
  const pinned = view.right - readoutWidth;
  const readoutDx = Math.min(0, Math.max(pinned, labelDx + labelWidth) - readoutLeft);
  return { labelDx, readoutDx };
}

const X_FIELDS = ['x', 'textX', 'cx', 'tipX'];

// Copy of a draw item with its x-type fields moved by dx (y, w, h and the Bloch y component stay).
export function shiftItem(item, dx) {
  if (dx === 0) return item;
  const out = { ...item };
  for (const f of X_FIELDS) if (typeof out[f] === 'number') out[f] += dx;
  return out;
}

export const isLabelItem = (g) => g.kind === 'label' || g.kind === 'inputLabel';
export const isReadoutItem = (g) => typeof g.kind === 'string' && g.kind.startsWith('readout');

export const stickyGutters = Object.freeze({
  viewportOf,
  stickyOffsets,
  shiftItem,
  isLabelItem,
  isReadoutItem,
});
