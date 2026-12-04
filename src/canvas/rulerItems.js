// =============================================================================
// src/canvas/rulerItems.js
// -----------------------------------------------------------------------------
// Display-list items for the column ruler above the grid and for the empty-circuit
// hint. The ruler is, top to bottom: a thin breakpoint dot strip (dot shown for a
// breakpoint, a faint ghost dot on hover), the 1-based column numbers (click =
// seek the debugger) and a band reserved for the playhead label. Pure; no DOM.
// Item coordinates are already transformed by the renderer's txf* functions.
// =============================================================================

import { gridGeometry } from '../editor/gridGeometry.js';

const DOT_RADIUS = 3;

export function rulerItems({ columns, breakpoints, currentColumn, hoverColumn = null, lg, cw, cg, hh, totalHeight, txfX, txfY, txfW, txfH, theme }) {
  const items = [];
  if (hh <= 0 || columns <= 0) return items;
  const breakpointSet = new Set(breakpoints);
  const gridWidth = columns * (cw + cg) - cg;
  const strip = Math.min(gridGeometry.rulerStrip, hh);
  const band = Math.min(gridGeometry.rulerBand, hh - strip);
  items.push({ kind: 'line', x1: txfX(lg), y1: txfY(-1), x2: txfX(lg + gridWidth), y2: txfY(-1), color: theme.border });
  const numberY = -hh + strip + (hh - strip - band) / 2;
  const dotY = -hh + strip / 2;
  for (let c = 0; c < columns; c++) {
    const cx = lg + c * (cw + cg) + cw / 2;
    const active = c === currentColumn;
    const marked = breakpointSet.has(c);
    if (marked || c === hoverColumn) {
      // Same item kind for both: `ghost` is the faint hover preview of a breakpoint not yet set.
      items.push({ kind: 'breakpointMarker', column: c, ghost: !marked, x: txfX(cx - DOT_RADIUS), y: txfY(dotY - DOT_RADIUS), w: txfW(2 * DOT_RADIUS), h: txfH(2 * DOT_RADIUS), color: theme.warning });
    }
    items.push({
      kind: 'rulerLabel',
      column: c,
      x: txfX(cx),
      y: txfY(numberY),
      w: 0,
      h: 0,
      text: String(c + 1),
      color: marked ? theme.warning : active ? theme.focus : theme.textMuted,
      bold: active || marked,
    });
  }
  return items;
}

export function emptyHintItem({ text, lg, gridWidth, totalHeight, txfX, txfY, theme }) {
  return { kind: 'emptyHint', x: txfX(lg + gridWidth / 2), y: txfY(totalHeight / 2), w: 0, h: 0, text, color: theme.textMuted };
}
