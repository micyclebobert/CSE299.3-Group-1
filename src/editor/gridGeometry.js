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
// Column ruler above the grid, top to bottom: breakpoint dot strip, column numbers, playhead label band.
// Rows start below it.
const rulerStrip = 10;
const rulerBand = 12;
const rulerHeight = 36;

// Right-hand gutter after the last column for the per-row readouts (P(1) bar, Bloch disc, entanglement badge).
const readoutGutter = 156;
// Empty columns drawn past the circuit so a blank circuit still shows a grid.
const minColumns = 8;

const colPitch = colWidth + colGap;
const rowPitch = rowHeight + rowGap;

export const gridGeometry = Object.freeze({
  colWidth,
  colGap,
  rowHeight,
  rowGap,
  labelGutter,
  rulerHeight,
  rulerStrip,
  rulerBand,
  readoutGutter,
  minColumns,
  colPitch,
  rowPitch,
  // Snap parameters are measured to cell centres.
  snap: Object.freeze({ colPitch, rowPitch, colOffset: labelGutter + colWidth / 2, rowOffset: rulerHeight + rowHeight / 2 }),
  // Centre of a cell in world (unscaled canvas) coordinates.
  cellCenter(column, row) {
    return { x: labelGutter + column * colPitch + colWidth / 2, y: rulerHeight + row * rowPitch + rowHeight / 2 };
  },
  // World x just past the last of `columns` columns (where the readout gutter starts).
  gridEndX(columns) {
    return columns > 0 ? labelGutter + columns * colPitch - colGap : labelGutter;
  },
  // Height of a box covering `span` rows.
  boxHeight(span) {
    return span * rowHeight + (span - 1) * rowGap;
  },
});
