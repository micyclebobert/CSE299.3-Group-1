// =============================================================================
// src/canvas/playheadItems.js
// -----------------------------------------------------------------------------
// Playhead display items. The playhead sits BETWEEN columns: boundary b means
// "after column b" (1-based count of completed columns; 0 = before column 1).
// Emits a dimming shade over the pending columns, the vertical line in the gap
// and its label in the ruler's label band. The label text normally comes from the
// controller's step/column map (`label`); playheadLabel() is only the fallback. Pure; no DOM.
// =============================================================================

import { gridGeometry } from '../editor/gridGeometry.js';

const SHADE_ALPHA = 0.45;

export function playheadLabel(boundary) {
  return boundary <= 0 ? 'start' : `after col ${boundary}`;
}

export function playheadItems({ boundary, label = null, columns, lg, cw, cg, hh, totalHeight, txfX, txfY, txfW, txfH, theme }) {
  if (!Number.isInteger(boundary) || boundary < 0 || columns <= 0) return [];
  const b = Math.min(boundary, columns);
  const items = [];
  const lineX = lg + b * (cw + cg) - cg / 2;
  const gridEnd = lg + columns * (cw + cg) - cg;
  if (b < columns) {
    items.push({ kind: 'playheadShade', x: txfX(lineX), y: txfY(0), w: txfW(gridEnd - lineX), h: txfH(totalHeight), color: theme.background, alpha: SHADE_ALPHA });
  }
  items.push({ kind: 'playheadLine', x1: txfX(lineX), y1: txfY(-hh + gridGeometry.rulerStrip), x2: txfX(lineX), y2: txfY(totalHeight), color: theme.focus });
  items.push({ kind: 'playheadLabel', x: txfX(lineX), y: txfY(-Math.min(gridGeometry.rulerBand, hh) / 2), w: 0, h: 0, text: label ?? playheadLabel(b), color: theme.focus, fill: theme.background });
  return items;
}
