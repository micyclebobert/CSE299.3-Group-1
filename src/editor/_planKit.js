// =============================================================================
// src/editor/_planKit.js
// -----------------------------------------------------------------------------
// Shared pieces of the structure planners (_structurePlans.js, _boxPlans.js).
// A plan is { ok: true, circuit, message } or { ok: false, title, reason,
// conflicts, options: [{ id, label, detail, circuit, message }] }. Options are
// always fully built and validated (their Circuit constructs) before they exist;
// an empty `options` list means the operation is restricted. Pure; no DOM.
// =============================================================================

import { describeConflict, layoutConflicts, widthTable } from '../circuit/_boxLayout.js';

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const rowName = (r) => `q${r}`;

// "q2" or "q1–q3".
export function rowRange(first, last) {
  return first === last ? rowName(first) : `${rowName(first)}–${rowName(last)}`;
}

// "column 3" or "columns 3–5" (zero-based indices in, one-based text out).
export function columnRange(first, last) {
  return first === last ? `column ${first + 1}` : `columns ${first + 1}–${last + 1}`;
}

export const boxRows = (gate) => rowRange(gate.target, gate.target + gate.rowSpan - 1);

// Unique, readable list: "'A', 'B'".
export function nameList(gates) {
  return [...new Set(gates.map((g) => `'${g.subcircuit ?? g.name}'`))].join(', ');
}

// The circuit with these columns (and row count), or null when the layout is invalid.
export function tryColumns(circuit, columns, numQubits = circuit.numQubits) {
  try {
    return numQubits === circuit.numQubits ? circuit.withColumns(columns) : circuit.withRows(numQubits, columns);
  } catch {
    return null;
  }
}

export const okPlan = (circuit, message, extra = {}) => ({ ok: true, circuit, message, ...extra });

export const restricted = (title, reason, conflicts = []) => ({ ok: false, title, reason, conflicts, options: [] });

// An option, or null when its circuit could not be built (null options are dropped by `obstructed`).
export function option(id, label, detail, circuit, message, extra = {}) {
  return circuit ? { id, label, detail, circuit, message, ...extra } : null;
}

// Plan that needs a decision; when no option survived, the operation is restricted.
export function obstructed(title, reason, conflicts, options) {
  const live = options.filter(Boolean);
  if (live.length === 0) return restricted(title, `${reason} No way of resolving this keeps the circuit valid.`, conflicts);
  return { ok: false, title, reason, conflicts, options: live };
}

export const conflictLines = (columns, widthOf) => layoutConflicts(columns, widthOf).map((c) => describeConflict(c, widthOf));

// Runs a layout repair limited to `group`; when that leaves the circuit invalid, retries for every box.
// -> { circuit, ...repairResult } or null.
export function repaired(circuit, columns, repair, group) {
  const widthOf = widthTable(circuit.subcircuits);
  for (const scope of group === null ? [null] : [new Set(group), null]) {
    const result = repair(columns, widthOf, scope);
    const next = tryColumns(circuit, result.columns);
    if (next) return { circuit: next, ...result };
  }
  return null;
}

// What a shiftRepair log did, as words ("inserted 2 columns", "expanded 1 sub-circuit").
export function describeShift(log) {
  const inserted = log.filter((e) => e.action === 'insert').length;
  const expanded = log.filter((e) => e.action === 'expand');
  const parts = [];
  if (inserted > 0) parts.push(`${plural(inserted, 'empty column')} inserted`);
  if (expanded.length > 0) parts.push(`${nameList(expanded.map((e) => e.gate))} expanded to fit`);
  return parts.join(', ');
}
