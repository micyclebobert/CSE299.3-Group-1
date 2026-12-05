// =============================================================================
// src/ui/canvas/_cellDescription.js
// -----------------------------------------------------------------------------
// One-sentence text for the cell the cursor or selection is on, kept in an
// off-screen live region so screen-reader users get what the canvas shows.
// Pure: the circuit-like object (columns[].gates[]) and gate info are injected.
// =============================================================================

import { describeGate } from '../details/_gateWords.js';
import { widthTable, boxSpan } from '../../circuit/_boxLayout.js';
import { gateAt } from '../../editor/hitTest.js';

function occupies(gate, row) {
  if (gate.target === row || gate.target2 === row) return true;
  if (Array.isArray(gate.rows) && gate.rows.includes(row)) return true;
  return (gate.controls ?? []).some((c) => c.row === row);
}

export function describeCell(circuit, cell, gateInfo) {
  if (!circuit || !cell || !Number.isInteger(cell.column) || !Number.isInteger(cell.row)) return '';
  if (cell.row < 0 || cell.row >= circuit.numQubits || cell.column < 0) return '';
  const where = `Column ${cell.column + 1}, qubit row ${cell.row}`;
  const column = circuit.columns[cell.column];
  const gate = column ? column.gates.find((g) => occupies(g, cell.row)) : null;
  if (!gate) {
    // A cell inside an expanded box's span (not its anchor column).
    const inside = gateAt(circuit, cell.column, cell.row);
    if (inside) {
      const last = inside.column + boxSpan(inside.gate, widthTable(circuit.subcircuits ?? {}));
      return `${where}: inside expanded subcircuit ${inside.gate.subcircuit} (columns ${inside.column + 1}\u2013${last}).`;
    }
  }
  const ctl = gate && (gate.controls ?? []).find((c) => c.row === cell.row);
  const role = ctl ? ` (${ctl.on === false ? 'anti-control' : 'control'} dot here)` : '';
  return gate ? `${where}${role}: ${describeGate(Array.isArray(gate.controls) ? gate : { controls: [], ...gate }, gateInfo)}.` : `${where}: empty.`;
}

