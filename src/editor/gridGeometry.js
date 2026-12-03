// =============================================================================
// src/editor/gridGeometry.js
// -----------------------------------------------------------------------------
// Single source of truth for the circuit grid's pixel geometry. The renderer,
// hit-testing (snap), drag ghost and drop overlay all derive from these numbers
// so they cannot drift apart. Pure data; no DOM.
// =============================================================================

const colWidth = 64;
const colGap = 16;
const rowHeight = 40;
const rowGap = 8;
// Wide enough for "q19" labels plus an 8 px gap before column 0 (box pins stay clear of labels).
const labelGutter = 64;

const colPitch = colWidth + colGap;
const rowPitch = rowHeight + rowGap;

export const gridGeometry = Object.freeze({
  colWidth,
  colGap,
  rowHeight,
  rowGap,
  labelGutter,
  colPitch,
  rowPitch,
  // Snap parameters are measured to cell centres.
  snap: Object.freeze({ colPitch, rowPitch, colOffset: labelGutter + colWidth / 2, rowOffset: rowHeight / 2 }),
  // Centre of a cell in world (unscaled canvas) coordinates.
  cellCenter(column, row) {
    return { x: labelGutter + column * colPitch + colWidth / 2, y: row * rowPitch + rowHeight / 2 };
  },
  // Height of a box covering `span` rows.
  boxHeight(span) {
    return span * rowHeight + (span - 1) * rowGap;
  },
});
