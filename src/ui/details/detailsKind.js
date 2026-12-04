// =============================================================================
// src/ui/details/detailsKind.js
// -----------------------------------------------------------------------------
// Chooses which Details card a selection shows. Pure: Selection in, plain data out.
//   gate    one selected gate cell
//   column  exactly one whole column
//   row     exactly one whole row
//   summary everything else (nothing selected, multi-selections, empty cells)
// =============================================================================

export function detailsKind(selection, selectedCell) {
  if (selectedCell) return { kind: 'gate', column: selectedCell.column, row: selectedCell.row };
  if (!selection || selection.isEmpty()) return { kind: 'summary', note: '' };
  const { cells, rows, columns } = selection;
  if (columns.length === 1 && rows.length === 0 && cells.length === 0) return { kind: 'column', column: columns[0] };
  if (rows.length === 1 && columns.length === 0 && cells.length === 0) return { kind: 'row', row: rows[0] };
  const count = cells.length + rows.length + columns.length;
  return { kind: 'summary', note: `${count} item${count === 1 ? '' : 's'} selected` };
}
