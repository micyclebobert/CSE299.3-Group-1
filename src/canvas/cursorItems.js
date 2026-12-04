// =============================================================================
// src/canvas/cursorItems.js
// -----------------------------------------------------------------------------
// Display-list items for the keyboard cursor: an outlined cell that is visible
// on empty cells too (with the armed gate drawn as a ghost label inside it),
// and the footprint of a pending paste. Pure; coordinates go through txf*.
// =============================================================================

import { columnX, rowY } from '../editor/_Layout.js';

export function cursorItems({ cursor, ghost, pastePreview, lg, cw, cg, rh, rg, txfX, txfY, txfW, txfH, theme }) {
  const items = [];
  const box = (kind, column, row, columns, rows, extra) => {
    const x = lg + columnX(column, cw, cg);
    const y = rowY(row, rh, rg);
    const w = columnX(column + columns - 1, cw, cg) + cw - columnX(column, cw, cg);
    const h = rowY(row + rows - 1, rh, rg) + rh - y;
    items.push({ kind, x: txfX(x), y: txfY(y), w: txfW(w), h: txfH(h), color: theme.focus, ...extra });
  };
  if (pastePreview) box('pastePreview', pastePreview.column, pastePreview.row, pastePreview.columns, pastePreview.rows, { label: 'Paste' });
  if (cursor) box('cursorCell', cursor.column, cursor.row, 1, 1, { label: ghost ?? null });
  return items;
}
