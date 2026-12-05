// =============================================================================
// src/editor/_placement.js
// -----------------------------------------------------------------------------
// Pure helpers shared by the editor's placement paths: which rows are blocked at a
// column (box spans and collapsed multi-step boxes included), a plain-language reason
// for a blocked cell, and insertion that reports layout errors as null. No DOM.
// =============================================================================

import { Circuit } from '../circuit/Circuit.js';
import { GateColumn } from '../circuit/GateColumn.js';
import { blockedRows, boxSpan, isWideCollapsed, widthTable } from '../circuit/_boxLayout.js';

// Rows a new gate cannot use at `column` (own gates, expanded spans, wide collapsed boxes), judged against `table`.
export function blockedAt(circuit, column, table = circuit.subcircuits) {
  return blockedRows(circuit.columns, widthTable(table), column, circuit.numQubits);
}

// Why `row` is unavailable at `column` (1-based column numbers, as the ruler shows them).
export function blockReason(circuit, column, row) {
  const widthOf = widthTable(circuit.subcircuits);
  const wide = (circuit.columns[column]?.gates ?? []).find((g) => isWideCollapsed(g, widthOf));
  if (wide) {
    return `column ${column + 1} is reserved by collapsed '${wide.name}' (${widthOf(wide.subcircuit)} steps); expand it to place gates beside it`;
  }
  for (let c = 0; c < column; c++) {
    for (const g of circuit.columns[c]?.gates ?? []) {
      if (g.subcircuit !== undefined && g.rows.includes(row) && c + boxSpan(g, widthOf) > column) {
        return `q${row} is covered by expanded '${g.name}' at column ${column + 1} (it spans columns ${c + 1}-${c + boxSpan(g, widthOf)})`;
      }
    }
  }
  return 'row occupied in column';
}

// Circuit with `gate` appended to `column`, or null when the layout is invalid.
export function tryInsert(circuit, column, gate, subcircuits) {
  try {
    return insertGate(circuit, column, gate, subcircuits);
  } catch {
    return null;
  }
}

// New circuit with `gate` appended to `column` (padding with empty columns).
export function insertGate(circuit, column, gate, subcircuits = circuit.subcircuits) {
  const existing = circuit.columns[column] ?? null;
  const nextColumns = [...circuit.columns];
  while (nextColumns.length < column) nextColumns.push(new GateColumn({ gates: [] }));
  const nextColumn = new GateColumn({ gates: existing ? [...existing.gates, gate] : [gate] });
  if (column < nextColumns.length) nextColumns[column] = nextColumn;
  else nextColumns.push(nextColumn);
  return new Circuit({ numQubits: circuit.numQubits, columns: nextColumns, subcircuits });
}

