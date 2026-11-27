// =============================================================================
// src/ui/browser-ui-subcircuits.js
// -----------------------------------------------------------------------------
// C-12: Subcircuits palette population and insertion workflows.
// DOM-only. Subcircuit entries (Bell, QFT2, Grover2) are rendered by
// AppController._renderPalette() via gateCatalog(). This module wires the
// insertion: placing a subcircuit entry expands its definition starting at
// the selected cell.
// =============================================================================

import { Circuit } from '../circuit/Circuit.js';
import { Gate, GateColumn } from '../circuit/GateColumn.js';

export function initSubcircuits(app, paletteEl) {
  if (!paletteEl) return { refresh: () => {} };
  return { refresh: () => {} };
}

export function placeSubcircuit(app, column, row, entry) {
  const definition = entry.definition;
  if (!definition || definition.length === 0) {
    app.setStatus(`Subcircuit '${entry.name}' has no definition.`);
    return { conflict: true, reason: 'empty-definition' };
  }
  const circuit = app.currentCircuit;
  if (!circuit) {
    return { conflict: true, reason: 'no-circuit' };
  }
  const n = circuit.numQubits;
  const firstGate = definition[0];
  const rowOffset = row - firstGate.target;

  for (const g of definition) {
    const rows = [g.target + rowOffset];
    if (g.target2 !== undefined) rows.push(g.target2 + rowOffset);
    for (const c of g.controls) rows.push(c.row + rowOffset);
    for (const r of rows) {
      if (!Number.isInteger(r) || r < 0 || r >= n) {
        app.setStatus(`Subcircuit '${entry.name}' would exceed qubit range at row ${r}.`);
        return { conflict: true, reason: 'out-of-range' };
      }
    }
  }

  const nextColumns = [...circuit.columns];
  const baseColumn = column;
  for (const g of definition) {
    const colIdx = baseColumn + (Number.isInteger(g.column) ? g.column : 0);
    while (nextColumns.length <= colIdx) {
      nextColumns.push(new GateColumn({ gates: [] }));
    }
    const existing = nextColumns[colIdx];
    const target = g.target + rowOffset;
    const target2 = g.target2 !== undefined ? g.target2 + rowOffset : undefined;
    const controls = g.controls.map((c) => ({ row: c.row + rowOffset, on: c.on }));
    const gate = new Gate({ name: g.name, target, target2, thetaRad: g.thetaRad, controls });
    const nextGates = existing ? [...existing.gates, gate] : [gate];
    nextColumns[colIdx] = new GateColumn({ gates: nextGates });
  }

  const nextCircuit = new Circuit({ numQubits: circuit.numQubits, columns: nextColumns });
  app.placeSubcircuitCircuit(nextCircuit);
  return { conflict: false };
}
