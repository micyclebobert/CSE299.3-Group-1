// =============================================================================
// src/ui/details/gateCard.js
// -----------------------------------------------------------------------------
// Pure card model for a selected gate: metadata text, the matrix as strings (θ
// applied), parameter limits, control rows and the free rows each control may
// move to. No DOM; the renderer only lays this data out.
// =============================================================================

import { formatComplex, formatPhase } from './formatComplex.js';
import { TWO_PI } from './angleControl.js';

const AXIS_NAMES = { x: 'X axis', y: 'Y axis', z: 'Z axis', 'x+z': '(X+Z)/√2 axis' };

export function usedRowsOf(gate) {
  if (gate.subcircuit !== undefined) return [...(gate.rows ?? [gate.target])];
  return [gate.target, ...(gate.target2 !== undefined ? [gate.target2] : []), ...gate.controls.map((c) => c.row)];
}

// Rows of `columnObj` that no gate uses (the rows a control or target may move to).
export function freeRowsFor(columnObj, numQubits) {
  const used = new Set();
  for (const g of columnObj ? columnObj.gates : []) for (const r of usedRowsOf(g)) used.add(r);
  const out = [];
  for (let r = 0; r < numQubits; r += 1) if (!used.has(r)) out.push(r);
  return out;
}

export function matrixCells(info, thetaRad) {
  const matrix = info ? info.matrix : null;
  if (!matrix) return null;
  if (matrix.kind === 'text') return { kind: 'text', text: matrix.text };
  const entries = matrix.kind === 'param' ? matrix.entries(thetaRad ?? 0) : matrix.entries;
  return { kind: 'grid', cells: entries.map((row) => row.map((z) => formatComplex(z))) };
}

export function blochAction(info, thetaRad) {
  if (!info || !info.bloch) return null;
  const angle = info.bloch.angleRad ?? thetaRad;
  if (angle === undefined || angle === null) return null;
  if (Math.abs(angle) < 1e-12) return 'Leaves the Bloch vector unchanged.';
  return `Rotates the Bloch sphere by ${formatPhase(angle)} about the ${AXIS_NAMES[info.bloch.axis] ?? 'axis'}.`;
}

// gate: placed gate; ctx: { info, bounds, columnObj, numQubits, replacements, column, row, lockedControls }.
// lockedControls: the gate needs its exact control count (CNOT, CZ, Toffoli, Cu1), so none may be added or removed.
export function gateCardModel(gate, ctx) {
  const { info, bounds, columnObj, numQubits, replacements = [], column, row, lockedControls = false } = ctx;
  if (gate.subcircuit !== undefined) {
    const rows = usedRowsOf(gate);
    return {
      kind: 'box', title: gate.subcircuit, family: 'subcircuit', name: gate.subcircuit,
      location: `column ${column + 1}, rows ${rows[0]}–${rows[rows.length - 1]}`, rowCount: rows.length,
    };
  }
  const free = freeRowsFor(columnObj, numQubits);
  const parameterized = gate.thetaRad !== undefined;
  return {
    kind: 'gate',
    name: gate.name,
    title: info && info.fullName ? info.fullName : gate.name,
    family: info ? info.family : 'gate',
    location: `column ${column + 1}, row ${row}`,
    summary: info ? info.summary : '',
    detail: info ? info.detail : '',
    onZero: info ? info.onZero : null,
    onOne: info ? info.onOne : null,
    matrix: matrixCells(info, gate.thetaRad),
    bloch: blochAction(info, gate.thetaRad),
    parameter: parameterized ? { thetaRad: gate.thetaRad, min: bounds ? bounds.min : -TWO_PI, max: bounds ? bounds.max : TWO_PI } : null,
    controls: gate.controls.map((c) => ({ row: c.row, on: c.on === true, removable: !lockedControls, options: [c.row, ...free].sort((a, b) => a - b) })),
    addableRows: lockedControls ? [] : free,
    target2: gate.target2 === undefined ? null : { row: gate.target2, options: [gate.target2, ...free].sort((a, b) => a - b) },
    replacements: replacements.map((e) => ({ name: e.name, label: e.label ?? e.name })),
  };
}

export const gateCard = Object.freeze({
  usedRowsOf,
  freeRowsFor,
  matrixCells,
  blochAction,
  gateCardModel,
});
