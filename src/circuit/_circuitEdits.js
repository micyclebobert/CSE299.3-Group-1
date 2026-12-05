// =============================================================================
// src/circuit/_circuitEdits.js
// -----------------------------------------------------------------------------
// Pure, immutable structural edits on a Circuit: insert/remove a row or column
// at an index. Row edits renumber targets, controls, target2 and subcircuit
// boxes. Edits that would corrupt a gate throw instead of guessing.
// =============================================================================

import { Gate, GateColumn } from './GateColumn.js';

// Copy of `gate` with every row index passed through `mapRow` (boxes keep their span).
function mapGateRows(gate, mapRow) {
  if (gate.subcircuit !== undefined) {
    return new Gate({ subcircuit: gate.subcircuit, target: mapRow(gate.target), rowSpan: gate.rowSpan, expanded: gate.expanded });
  }
  return new Gate({
    name: gate.name,
    target: mapRow(gate.target),
    target2: gate.target2 === undefined ? undefined : mapRow(gate.target2),
    thetaRad: gate.thetaRad,
    controls: gate.controls.map((c) => ({ row: mapRow(c.row), on: c.on })),
  });
}

export function shiftGate(gate, deltaRow) {
  return mapGateRows(gate, (r) => r + deltaRow);
}

function mapColumns(circuit, mapRow) {
  return circuit.columns.map((column) => new GateColumn({ gates: column.gates.map((g) => mapGateRows(g, mapRow)) }));
}

// True when no gate target, target2, control or box row sits on row q.
export function rowIsFree(circuit, q) {
  return circuit.columns.every((column) => column.gates.every((g) => !g.rows.includes(q)));
}

// New empty row at index q (0..numQubits): rows q and below move down by one.
export function insertRowAt(circuit, q) {
  if (!Number.isInteger(q) || q < 0 || q > circuit.numQubits) {
    throw new RangeError(`Row index ${q} is out of range [0, ${circuit.numQubits}]`);
  }
  for (const column of circuit.columns) {
    for (const g of column.gates) {
      if (g.subcircuit !== undefined && q > g.target && q < g.target + g.rowSpan) {
        throw new Error(`Cannot insert a row inside subcircuit '${g.subcircuit}'`);
      }
    }
  }
  return circuit.withRows(circuit.numQubits + 1, mapColumns(circuit, (r) => (r >= q ? r + 1 : r)));
}

// Removes row q; refuses while any gate touches it, and for the last remaining row.
export function removeRowAt(circuit, q) {
  if (!Number.isInteger(q) || q < 0 || q >= circuit.numQubits) {
    throw new RangeError(`Row index ${q} is out of range [0, ${circuit.numQubits - 1}]`);
  }
  if (circuit.numQubits <= 1) throw new Error('Cannot remove the last qubit row');
  if (!rowIsFree(circuit, q)) throw new Error(`Cannot remove row ${q}: a gate uses it`);
  return circuit.withRows(circuit.numQubits - 1, mapColumns(circuit, (r) => (r > q ? r - 1 : r)));
}

// New empty column at index c (0..columns.length).
export function insertColumnAt(circuit, c) {
  return circuit.withColumnAt(c, new GateColumn({ gates: [] }));
}

export function removeColumnAt(circuit, c) {
  if (!Number.isInteger(c) || c < 0 || c >= circuit.columns.length) {
    throw new RangeError(`Column index ${c} is out of range [0, ${circuit.columns.length - 1}]`);
  }
  return circuit.withColumns(circuit.columns.filter((_, i) => i !== c));
}


// After an edit that removed gates (delete, cut, move, group): drops the trailing columns that edit emptied, so the
// end of the circuit follows the last remaining gate. Columns that were already empty before the edit stay.
export function trimEmptiedTail(before, after) {
  let n = after.columns.length;
  const wasUsed = (c) => c < before.columns.length && before.columns[c].gates.length > 0;
  while (n > 0 && after.columns[n - 1].gates.length === 0 && wasUsed(n - 1)) n -= 1;
  return n === after.columns.length ? after : after.withColumns(after.columns.slice(0, n));
}
