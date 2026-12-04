// =============================================================================
// src/editor/Selection.js
// -----------------------------------------------------------------------------
// Immutable canvas selection: individual cells, whole rows and column ranges.
// Cells are (column, row) pairs; a whole row or column is stored as just its
// index, so it stays correct as the circuit grows. Pure; no DOM.
// dims = { numQubits, numColumns } is needed only to resolve whole rows/columns.
// =============================================================================

const key = (column, row) => `${column},${row}`;
const asSortedInts = (list) => [...new Set(list)].filter((n) => Number.isInteger(n) && n >= 0).sort((a, b) => a - b);
const range = (a, b) => {
  const out = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(i);
  return out;
};

export class Selection {
  constructor({ cells = [], rows = [], columns = [] } = {}) {
    const seen = new Map();
    for (const c of cells) {
      if (Number.isInteger(c.column) && Number.isInteger(c.row) && c.column >= 0 && c.row >= 0) seen.set(key(c.column, c.row), { column: c.column, row: c.row });
    }
    this._cells = Object.freeze([...seen.values()].sort((a, b) => a.column - b.column || a.row - b.row).map((c) => Object.freeze(c)));
    this._keys = new Set(seen.keys());
    this._rows = Object.freeze(asSortedInts(rows));
    this._columns = Object.freeze(asSortedInts(columns));
    Object.freeze(this);
  }

  static empty() { return new Selection(); }
  static ofCell(column, row) { return new Selection({ cells: [{ column, row }] }); }
  static ofRect(column0, row0, column1, row1) {
    const cells = [];
    for (const column of range(column0, column1)) for (const row of range(row0, row1)) cells.push({ column, row });
    return new Selection({ cells });
  }
  static ofRows(row0, row1 = row0) { return new Selection({ rows: range(row0, row1) }); }
  static ofColumns(column0, column1 = column0) { return new Selection({ columns: range(column0, column1) }); }

  get cells() { return this._cells; }
  get rows() { return this._rows; }
  get columns() { return this._columns; }

  isEmpty() { return this._cells.length === 0 && this._rows.length === 0 && this._columns.length === 0; }

  // Exactly one explicit cell and nothing else.
  isSingleCell() { return this._cells.length === 1 && this._rows.length === 0 && this._columns.length === 0; }

  contains(column, row) {
    return this._keys.has(key(column, row)) || this._rows.includes(row) || this._columns.includes(column);
  }

  // Every selected cell inside dims, whole rows/columns expanded; sorted by column then row.
  resolve({ numQubits, numColumns }) {
    const out = new Map();
    const add = (column, row) => { if (column < numColumns && row < numQubits) out.set(key(column, row), { column, row }); };
    for (const c of this._cells) add(c.column, c.row);
    for (const row of this._rows) for (let column = 0; column < numColumns; column++) add(column, row);
    for (const column of this._columns) for (let row = 0; row < numQubits; row++) add(column, row);
    return [...out.values()].sort((a, b) => a.column - b.column || a.row - b.row);
  }

  // Smallest rectangle covering the selection, or null when it resolves to nothing.
  bounds(dims) {
    const cells = this.resolve(dims);
    if (cells.length === 0) return null;
    const columns = cells.map((c) => c.column);
    const rows = cells.map((c) => c.row);
    return { column0: Math.min(...columns), column1: Math.max(...columns), row0: Math.min(...rows), row1: Math.max(...rows) };
  }

  // Row / column extent of the selection regardless of circuit size (a whole row needs no columns).
  rowSpan() {
    const rows = [...this._rows, ...this._cells.map((c) => c.row)];
    return rows.length ? { row0: Math.min(...rows), row1: Math.max(...rows) } : null;
  }

  columnSpan() {
    const columns = [...this._columns, ...this._cells.map((c) => c.column)];
    return columns.length ? { column0: Math.min(...columns), column1: Math.max(...columns) } : null;
  }

  union(other) {
    return new Selection({
      cells: [...this._cells, ...other._cells],
      rows: [...this._rows, ...other._rows],
      columns: [...this._columns, ...other._columns],
    });
  }

  // Plain-data form for renderers: no class instances cross the canvas boundary.
  toView() {
    return { cells: this._cells.map((c) => ({ column: c.column, row: c.row })), rows: [...this._rows], columns: [...this._columns] };
  }
}
