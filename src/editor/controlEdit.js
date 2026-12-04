// =============================================================================
// src/editor/controlEdit.js
// -----------------------------------------------------------------------------
// Pure helpers for editing a placed gate's controls from the canvas: which gate
// owns a control dot, which rows are taken in a column, and the control lists
// produced by "cycle" (none -> control -> anti-control -> none) and "move".
// =============================================================================

export function columnUsedRows(column) {
  const used = new Set();
  if (column) for (const g of column.gates) for (const r of g.rows) used.add(r);
  return used;
}

// The gate in `columnObj` that has a control or anti-control dot on `row`, else null.
export function controlOwnerAt(columnObj, row) {
  if (!columnObj) return null;
  return columnObj.gates.find((g) => g.controls.some((c) => c.row === row)) ?? null;
}

// none -> control (on) -> anti-control (off) -> none.
export function cycleControlList(controls, row) {
  const current = controls.find((c) => c.row === row);
  if (!current) return [...controls, { row, on: true }];
  if (current.on) return controls.map((c) => (c.row === row ? { row, on: false } : c));
  return controls.filter((c) => c.row !== row);
}

// Moves the control on `fromRow` to `toRow`, keeping its on/off state.
export function moveControlList(controls, fromRow, toRow) {
  return controls.map((c) => (c.row === fromRow ? { row: toRow, on: c.on } : c));
}

export const controlEdit = Object.freeze({
  columnUsedRows,
  controlOwnerAt,
  cycleControlList,
  moveControlList,
});
