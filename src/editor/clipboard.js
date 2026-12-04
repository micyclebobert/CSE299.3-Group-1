// =============================================================================
// src/editor/clipboard.js
// -----------------------------------------------------------------------------
// Pure copy / delete / paste of the gates under a Selection. A clip stores its
// gates relative to its own top-left corner plus the subcircuit definitions it
// needs. Pasting merges into free columns or inserts new ones. No DOM.
// =============================================================================

import { Circuit } from '../circuit/Circuit.js';
import { GateColumn } from '../circuit/GateColumn.js';
import { shiftGate } from '../circuit/circuitEdits.js';
import { subcircuitClosure } from '../circuit/circuitGroup.js';

// A gate is picked when its target cell (any covered cell for a box) is selected.
export function gatesInSelection(circuit, selection) {
  const out = [];
  circuit.columns.forEach((column, c) => {
    for (const gate of column.gates) {
      const anchors = gate.subcircuit !== undefined ? gate.rows : [gate.target];
      if (anchors.some((r) => selection.contains(c, r))) out.push({ column: c, gate });
    }
  });
  return out;
}

// null when nothing is selected. clip = { columnCount, rowCount, origin, columns: Gate[][], subcircuits }.
export function copySelection(circuit, selection) {
  const picked = gatesInSelection(circuit, selection);
  if (picked.length === 0) return null;
  const column0 = Math.min(...picked.map((x) => x.column));
  const column1 = Math.max(...picked.map((x) => x.column));
  const row0 = Math.min(...picked.flatMap((x) => x.gate.rows));
  const row1 = Math.max(...picked.flatMap((x) => x.gate.rows));
  const columns = [];
  for (let c = column0; c <= column1; c++) columns.push(picked.filter((x) => x.column === c).map((x) => shiftGate(x.gate, -row0)));
  const names = picked.filter((x) => x.gate.subcircuit !== undefined).map((x) => x.gate.subcircuit);
  return Object.freeze({
    columnCount: column1 - column0 + 1,
    rowCount: row1 - row0 + 1,
    origin: Object.freeze({ column: column0, row: row0 }),
    columns,
    subcircuits: subcircuitClosure(circuit.subcircuits, names),
  });
}

// Circuit without the selected gates (the same circuit when none are selected).
export function deleteSelection(circuit, selection) {
  const picked = new Set(gatesInSelection(circuit, selection).map((x) => x.gate));
  if (picked.size === 0) return circuit;
  return circuit.withColumns(circuit.columns.map((column) => new GateColumn({ gates: column.gates.filter((g) => !picked.has(g)) })));
}

// Clip column i always lands at column + i. insert: true forces fresh columns; otherwise a
// clip column merges into the existing one when its rows are free there. Throws when it cannot fit.
export function pasteClip(circuit, clip, column, row, { insert = false } = {}) {
  if (!clip) throw new Error('Clipboard is empty');
  if (!Number.isInteger(column) || column < 0 || !Number.isInteger(row) || row < 0) throw new RangeError('Invalid paste position');
  if (row + clip.rowCount > circuit.numQubits) throw new Error(`Clipboard needs ${clip.rowCount} rows from row ${row}, but the circuit has ${circuit.numQubits}`);
  const table = { ...circuit.subcircuits };
  for (const name of Object.keys(clip.subcircuits)) {
    if (table[name] && !table[name].isEqualTo(clip.subcircuits[name])) throw new Error(`Subcircuit '${name}' already exists with a different definition`);
    table[name] = clip.subcircuits[name];
  }
  const columns = [...circuit.columns];
  clip.columns.forEach((gates, i) => {
    const at = column + i;
    const shifted = gates.map((g) => shiftGate(g, row));
    while (columns.length < at) columns.push(new GateColumn({ gates: [] }));
    const existing = columns[at];
    const used = new Set(existing ? existing.gates.flatMap((g) => g.rows) : []);
    const fits = !insert && existing && shifted.every((g) => g.rows.every((r) => !used.has(r)));
    if (fits) columns[at] = new GateColumn({ gates: [...existing.gates, ...shifted] });
    else columns.splice(at, 0, new GateColumn({ gates: shifted }));
  });
  return new Circuit({ numQubits: circuit.numQubits, columns, subcircuits: table });
}

export const clipboard = Object.freeze({
  gatesInSelection,
  copySelection,
  deleteSelection,
  pasteClip,
});
