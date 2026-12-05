// =============================================================================
// src/circuit/_circuitGroup.js
// -----------------------------------------------------------------------------
// Pure "group into subcircuit": replaces a rectangle of gates (contiguous rows
// x columns) with one named subcircuit box and records the definition in the
// circuit's subcircuits table. Refuses when a gate straddles the rectangle.
// =============================================================================

import { Circuit } from './Circuit.js';
import { GateColumn, Gate } from './GateColumn.js';
import { shiftGate } from './_circuitEdits.js';
import { widthTable, layoutConflicts } from './_boxLayout.js';
import { shiftRepair, withExpanded, replaceGateIn } from './_layoutRepair.js';

// `names` plus every subcircuit those definitions use, as a name -> Circuit table.
export function subcircuitClosure(table, names) {
  const out = Object.create(null);
  const visit = (name) => {
    if (out[name] || !table[name]) return;
    out[name] = table[name];
    for (const column of table[name].columns) for (const g of column.gates) if (g.subcircuit !== undefined) visit(g.subcircuit);
  };
  for (const name of names) visit(name);
  return out;
}

// rect = { column0, column1, row0, row1 } (inclusive). Returns { circuit, definition, box: { column, row, rowSpan } }.
export function groupIntoSubcircuit(circuit, rect, name) {
  if (typeof name !== 'string' || name.trim() === '') throw new Error('A subcircuit needs a name');
  if (circuit.subcircuits[name]) throw new Error(`A subcircuit named '${name}' already exists`);
  const { column0, column1, row0, row1 } = rect;
  if (![column0, column1, row0, row1].every(Number.isInteger) || column0 < 0 || row0 < 0 || column1 < column0 || row1 < row0
    || column1 >= circuit.columns.length || row1 >= circuit.numQubits) {
    throw new RangeError('Selection is outside the circuit');
  }
  const inside = [];
  for (let c = column0; c <= column1; c++) {
    for (const gate of circuit.columns[c].gates) {
      const touching = gate.rows.filter((r) => r >= row0 && r <= row1).length;
      if (touching === 0) continue;
      if (touching !== new Set(gate.rows).size) throw new Error(`Gate '${gate.name}' at column ${c} reaches outside the selection`);
      inside.push({ column: c, gate });
    }
  }
  if (inside.length === 0) throw new Error('The selection contains no gates');
  const top = Math.min(...inside.map((x) => Math.min(...x.gate.rows)));
  const bottom = Math.max(...inside.map((x) => Math.max(...x.gate.rows)));
  const first = Math.min(...inside.map((x) => x.column));
  const last = Math.max(...inside.map((x) => x.column));
  const rowSpan = bottom - top + 1;
  const names = inside.filter((x) => x.gate.subcircuit !== undefined).map((x) => x.gate.subcircuit);
  const defColumns = [];
  for (let c = first; c <= last; c++) {
    defColumns.push(new GateColumn({ gates: inside.filter((x) => x.column === c).map((x) => shiftGate(x.gate, -top)) }));
  }
  const definition = new Circuit({ numQubits: rowSpan, columns: defColumns, subcircuits: subcircuitClosure(circuit.subcircuits, names) });
  const removed = new Set(inside.map((x) => x.gate));
  const box = new Gate({ subcircuit: name, target: top, rowSpan });
  let columns = circuit.columns.map((column, c) => {
    const gates = column.gates.filter((g) => !removed.has(g));
    if (c === first) gates.push(box);
    return new GateColumn({ gates });
  });
  const table = { ...circuit.subcircuits, [name]: definition };
  const widthOf = widthTable(table);
  // Gates left beside the selection keep running in parallel: the box expands and later
  // columns make room where its span would overlap them (never silently overlapping).
  if (layoutConflicts(columns, widthOf).length > 0) {
    const long = withExpanded(box, true);
    columns = shiftRepair(replaceGateIn(columns, first, box, long), widthOf, new Set([long])).columns;
  }
  const next = new Circuit({ numQubits: circuit.numQubits, columns, subcircuits: table });
  return { circuit: next, definition, box: { column: first, row: top, rowSpan } };
}

