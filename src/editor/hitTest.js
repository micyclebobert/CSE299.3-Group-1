// =============================================================================
// src/editor/hitTest.js
// -----------------------------------------------------------------------------
// Pure mapping from world (unscaled canvas) pixels to grid regions: the column
// ruler, a row label, a cell, or empty space; plus the cell range a rubber band
// covers. Uses gridGeometry only. No DOM.
// dims = { numQubits, numColumns } (numColumns may include empty visible columns).
// =============================================================================

import { gridGeometry } from './gridGeometry.js';

const { labelGutter, rulerHeight, rulerStrip, colPitch, rowPitch, colWidth, colGap, rowGap, rowHeight } = gridGeometry;

// Index of the cell (column or row) whose pitch slot contains the offset, gaps split evenly.
const slot = (offset, pitch, gap) => Math.floor((offset + gap / 2) / pitch);

export function hitTest(x, y, dims) {
  if (y < rulerHeight) {
    if (x < labelGutter) return { region: 'corner' };
    // zone: the top strip (16 px tall, full column wide) toggles a breakpoint; the number area seeks the debugger.
    return { region: 'ruler', zone: y < rulerStrip ? 'breakpoint' : 'number', column: Math.max(0, slot(x - labelGutter, colPitch, colGap)) };
  }
  const row = slot(y - rulerHeight, rowPitch, rowGap);
  const inRows = row >= 0 && row < dims.numQubits;
  if (x < labelGutter) return inRows ? { region: 'rowLabel', row } : { region: 'empty' };
  const column = slot(x - labelGutter, colPitch, colGap);
  if (!inRows || column < 0 || column >= dims.numColumns) return { region: 'empty', column, row };
  return { region: 'cell', column, row };
}

// Inclusive cell range whose rectangles intersect the band, or null when it touches none.
export function bandCells(rect, dims) {
  const xMin = Math.min(rect.x0, rect.x1);
  const xMax = Math.max(rect.x0, rect.x1);
  const yMin = Math.min(rect.y0, rect.y1);
  const yMax = Math.max(rect.y0, rect.y1);
  const column0 = Math.max(0, Math.ceil((xMin - labelGutter - colWidth) / colPitch));
  const column1 = Math.min(dims.numColumns - 1, Math.floor((xMax - labelGutter) / colPitch));
  const row0 = Math.max(0, Math.ceil((yMin - rulerHeight - rowHeight) / rowPitch));
  const row1 = Math.min(dims.numQubits - 1, Math.floor((yMax - rulerHeight) / rowPitch));
  if (column0 > column1 || row0 > row1) return null;
  return { column0, column1, row0, row1 };
}
