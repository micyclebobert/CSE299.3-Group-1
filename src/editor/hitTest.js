// =============================================================================
// src/editor/hitTest.js
// -----------------------------------------------------------------------------
// Pure mapping from world (unscaled canvas) pixels to grid regions: the column
// ruler, a row label, a cell, or empty space; plus the cell range a rubber band
// covers. Uses gridGeometry only. No DOM.
// dims = { numQubits, numColumns, circuit? } (numColumns may include empty visible columns). With `circuit`,
// cell hits also carry `gate` and `anchor` (its column) when a gate or an expanded box's span covers the cell.
// =============================================================================

import { gridGeometry } from './gridGeometry.js';
import { widthTable, gridExtent, gateAtCell } from '../circuit/_boxLayout.js';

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
  const found = dims.circuit ? gateAt(dims.circuit, column, row) : null;
  return found ? { region: 'cell', column, row, gate: found.gate, anchor: found.column } : { region: 'cell', column, row };
}

// Columns as layout code needs them: tolerates stub columns without a gates list.
const layoutColumns = (circuit) => (circuit.columns ?? []).map((col) => (col && Array.isArray(col.gates) ? col : { gates: [] }));

// The gate drawn at (column, row), including span cells of an expanded box: { gate, column (anchor) } or null.
export function gateAt(circuit, column, row) {
  return gateAtCell(layoutColumns(circuit), widthTable(circuit.subcircuits ?? {}), column, row);
}

// Hit-test dims for a circuit: the drawable extent (trailing spans included), at least `minColumns`.
export function gridDims(circuit, minColumns = 0) {
  const extent = gridExtent(layoutColumns(circuit), widthTable(circuit.subcircuits ?? {}));
  return { numQubits: circuit.numQubits ?? 0, numColumns: Math.max(extent, minColumns), circuit };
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
