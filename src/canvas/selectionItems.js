// =============================================================================
// src/canvas/selectionItems.js
// -----------------------------------------------------------------------------
// Display-list items for the selection highlight (cells, whole-row bands,
// whole-column bands) and the rubber band. Pure; coordinates go through the
// renderer's txf* functions. selection = { cells, rows, columns } plain data.
// =============================================================================

import { columnX, rowY } from '../editor/_Layout.js';

const BAND_ALPHA = 0.18;

export function selectionItems({ selection, lg, cw, cg, rh, rg, hh, gridWidth, totalHeight, txfX, txfY, txfW, txfH, theme }) {
  const items = [];
  if (!selection) return items;
  const color = theme.accent;
  const cell = (kind, x, y, w, h) => items.push({ kind, x: txfX(x), y: txfY(y), w: txfW(w), h: txfH(h), color, alpha: BAND_ALPHA });
  for (const row of selection.rows) cell('selectionBand', 0, rowY(row, rh, rg), lg + gridWidth, rh);
  for (const column of selection.columns) cell('selectionBand', lg + columnX(column, cw, cg), -hh, cw, totalHeight + hh);
  for (const c of selection.cells) cell('selectionCell', lg + columnX(c.column, cw, cg), rowY(c.row, rh, rg), cw, rh);
  return items;
}

// Band corners are world pixels (already relative to the canvas origin, below the ruler offset).
export function rubberBandItem({ rect, txfX, txfY, txfW, txfH, hh, theme }) {
  if (!rect) return null;
  const x = Math.min(rect.x0, rect.x1);
  const y = Math.min(rect.y0, rect.y1) - hh;
  return { kind: 'rubberBand', x: txfX(x), y: txfY(y), w: txfW(Math.abs(rect.x1 - rect.x0)), h: txfH(Math.abs(rect.y1 - rect.y0)), color: theme.accent, alpha: 0.2 };
}

const HIGHLIGHT_ALPHA = 0.14;

// Soft overlay for rows/columns an analysis result refers to ({ rows, columns } or null).
export function highlightItems({ highlights, lg, cw, cg, rh, rg, hh, gridWidth, totalHeight, txfX, txfY, txfW, txfH, theme }) {
  const items = [];
  if (!highlights) return items;
  const band = (x, y, w, h) => items.push({ kind: 'selectionBand', x: txfX(x), y: txfY(y), w: txfW(w), h: txfH(h), color: theme.entanglementGlow, alpha: HIGHLIGHT_ALPHA });
  for (const row of highlights.rows) band(0, rowY(row, rh, rg), lg + gridWidth, rh);
  for (const column of highlights.columns) band(lg + columnX(column, cw, cg), -hh, cw, totalHeight + hh);
  return items;
}
