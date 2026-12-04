// =============================================================================
// src/ui/canvas/regionHoverInfo.js
// -----------------------------------------------------------------------------
// Hover-card text for canvas regions that are not a gate body: control dots,
// the column ruler, row labels and empty cells while a palette gate is armed.
// Each result is a legend { title, description, theta: null, lines, hint } for
// GateHoverCard. Only behaviour wired in _placementView / _selectionView is
// described. Pure text; no DOM.
// =============================================================================

import { controlOwnerAt } from '../../editor/_controlEdit.js';

const legend = (title, description, lines = [], hint = '') => ({ title, description, theta: null, lines, hint });

export function controlHoverInfo(owner, control, column, gateLabel) {
  const on = control.on !== false;
  const state = on ? '|1⟩' : '|0⟩';
  return legend(
    on ? 'Control (●)' : 'Anti-control (○)',
    `${on ? 'Control' : 'Anti-control'} for ${gateLabel} on row ${owner.target}: the gate acts only when row ${control.row} is ${state}.`,
    [`Column ${column + 1}, row ${control.row}`],
    'Drag within the column to move it · Alt+click its row to cycle control, anti-control, none',
  );
}

export function rulerHoverInfo(zone, column) {
  if (zone === 'breakpoint') {
    return legend(`Column ${column + 1} breakpoint`, `Click to toggle a breakpoint on column ${column + 1}.`);
  }
  return legend(`Column ${column + 1}`, `Click to step the debugger to just after column ${column + 1} and select the column.`, [], 'Shift+click extends the column selection');
}

export function rowLabelHoverInfo(row) {
  return legend(`Row q${row}`, `Click to select all of row ${row}.`, [], 'Shift+click extends the selection · right-click for row actions');
}

export function armedCellHoverInfo(entry, cell) {
  const name = entry.subcircuit !== undefined ? `subcircuit ${entry.subcircuit}` : entry.name;
  return legend(`Place ${name}`, `Click to place ${name} here.`, [`Column ${cell.column + 1}, row ${cell.row}`]);
}

// Legend for a cell with no gate body: a control dot, or an empty in-grid cell while `entry` is armed; else null.
export function cellRegionInfo(circuit, cell, entry) {
  const owner = controlOwnerAt((circuit.columns ?? [])[cell.column], cell.row);
  if (owner) return controlHoverInfo(owner, owner.controls.find((c) => c.row === cell.row), cell.column, owner.subcircuit ?? owner.name);
  const inGrid = cell.column >= 0 && cell.row >= 0 && cell.row < circuit.numQubits;
  return entry && inGrid ? armedCellHoverInfo(entry, cell) : null;
}
