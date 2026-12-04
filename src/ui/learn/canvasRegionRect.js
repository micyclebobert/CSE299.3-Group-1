// =============================================================================
// src/ui/learn/canvasRegionRect.js
// -----------------------------------------------------------------------------
// Pure: maps a canvas region id ("ruler", "readouts", "grid", "row-N") to a
// client-space rectangle, from the canvas bounding rect, the render scale and
// the circuit size. Returns null for an unknown region or one that is off grid.
// =============================================================================

import { gridGeometry as G } from '../../editor/gridGeometry.js';

export function canvasRegionRect(id, { rect, scale = 1, columns, numQubits }) {
  const cols = Math.max(columns, G.minColumns);
  const endX = G.gridEndX(cols);
  const world = (x, y, w, h) => ({ left: rect.left + x * scale, top: rect.top + y * scale, width: w * scale, height: h * scale });
  const gridHeight = numQubits * G.rowPitch - G.rowGap;
  if (id === 'ruler') return world(G.labelGutter, 0, endX - G.labelGutter, G.rulerHeight);
  if (id === 'grid') return world(0, G.rulerHeight, endX, gridHeight);
  if (id === 'readouts') return world(endX + G.colGap, G.rulerHeight, G.readoutGutter, gridHeight);
  const colMatch = /^column-(\d+)$/.exec(String(id));
  if (colMatch) return world(G.labelGutter + Number(colMatch[1]) * G.colPitch, 0, G.colPitch - G.colGap, G.rulerHeight + gridHeight);
  const match = /^row-(\d+)$/.exec(String(id));
  if (!match || Number(match[1]) >= numQubits) return null;
  return world(0, G.rulerHeight + Number(match[1]) * G.rowPitch, endX, G.rowHeight);
}
