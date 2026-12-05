// =============================================================================
// src/circuit/_layoutRepair.js
// -----------------------------------------------------------------------------
// Pure repairs for box placement conflicts (rules in _boxLayout.js), plus a raw
// document form so candidates can be edited before they are validated.
//
// A raw document is { numQubits, columns, defs } where defs maps every
// definition name (any depth) to { numQubits, columns }. Gate and GateColumn
// stay real objects; only Circuit construction (which validates layout) is
// deferred to buildCircuit().
//
// Repairs never move a box's anchor relative to its own rows:
//   shift   - expand wide collapsed boxes that cannot stay collapsed and insert
//             empty columns where a span is blocked. Inserting an empty column
//             never creates a conflict, so this always terminates.
//   remove  - delete the gates that block a box (the party not in `group`).
//   unequip - delete the boxes in `group` that take part in a conflict.
// `group` (a Set of Gate objects, or null for "every box") limits a repair to
// conflicts involving those boxes; boxes replaced while repairing join it.
// =============================================================================

import { Circuit } from './Circuit.js';
import { Gate, GateColumn } from './GateColumn.js';
import { layoutConflicts, widthTable } from './_boxLayout.js';

const EMPTY = new GateColumn({ gates: [] });
const MAX_STEPS = 10000;

// Copy of a box with a different expanded flag (other gates are returned unchanged).
export function withExpanded(gate, expanded) {
  if (gate.subcircuit === undefined || gate.expanded === expanded) return gate;
  return new Gate({ subcircuit: gate.subcircuit, target: gate.target, rowSpan: gate.rowSpan, expanded });
}

// Columns with an empty column inserted at `at` (padding with empty columns when past the end).
export function insertEmptyColumn(columns, at) {
  const next = [...columns];
  while (next.length < at) next.push(EMPTY);
  next.splice(at, 0, EMPTY);
  return next;
}

// Columns with `oldGate` (in column `column`) replaced by `newGate`.
export function replaceGateIn(columns, column, oldGate, newGate) {
  return columns.map((col, c) => (c !== column ? col
    : new GateColumn({ gates: col.gates.map((g) => (g === oldGate ? newGate : g)) })));
}

// Columns without the gates in `doomed` (a Set of Gate objects).
export function removeGates(columns, doomed) {
  return columns.map((col) => (col.gates.some((g) => doomed.has(g))
    ? new GateColumn({ gates: col.gates.filter((g) => !doomed.has(g)) }) : col));
}

const involves = (group) => (c) => group === null || group.has(c.owner) || group.has(c.other);

// The box a conflict is about when only `group` changed: prefer the owner.
function subjectOf(conflict, group) {
  if (group === null || group.has(conflict.owner)) return conflict.owner;
  return conflict.other;
}

// Make room. Returns { columns, log } where log lists { action: 'expand'|'insert', column, gate }.
export function shiftRepair(columns, widthOf, group = null) {
  let cols = columns;
  const log = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const conflict = layoutConflicts(cols, widthOf).find(involves(group));
    if (!conflict) return { columns: cols, log };
    if (conflict.kind === 'span') {
      cols = insertEmptyColumn(cols, conflict.otherColumn);
      log.push({ action: 'insert', column: conflict.otherColumn, gate: conflict.owner });
      continue;
    }
    // 'shared': the collapsed owner expands; 'inSpan': the collapsed box inside the span expands.
    const box = conflict.kind === 'shared' ? conflict.owner : conflict.other;
    const at = conflict.kind === 'shared' ? conflict.ownerColumn : conflict.otherColumn;
    const expanded = withExpanded(box, true);
    cols = replaceGateIn(cols, at, box, expanded);
    if (group !== null && group.has(box)) group.add(expanded);
    log.push({ action: 'expand', column: at, gate: box });
  }
  throw new Error('Layout repair did not converge');
}

// Remove whatever blocks the boxes in `group`. Returns { columns, removed: Gate[] }.
export function removeBlockingRepair(columns, widthOf, group = null) {
  let cols = columns;
  const removed = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const conflict = layoutConflicts(cols, widthOf).find(involves(group));
    if (!conflict) return { columns: cols, removed };
    const keep = subjectOf(conflict, group);
    const doomed = keep === conflict.owner ? conflict.other : conflict.owner;
    cols = removeGates(cols, new Set([doomed]));
    removed.push(doomed);
  }
  throw new Error('Layout repair did not converge');
}

// Remove the boxes of `group` that take part in a conflict. Returns { columns, removed: Gate[] }.
export function unequipRepair(columns, widthOf, group = null) {
  let cols = columns;
  const removed = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const conflict = layoutConflicts(cols, widthOf).find(involves(group));
    if (!conflict) return { columns: cols, removed };
    const doomed = subjectOf(conflict, group);
    cols = removeGates(cols, new Set([doomed]));
    removed.push(doomed);
  }
  throw new Error('Layout repair did not converge');
}

// ---------------------------------------------------------------------------
// Raw documents
// ---------------------------------------------------------------------------

export function rawDocument(circuit) {
  const defs = {};
  for (const name of Object.keys(circuit.subcircuits)) {
    const def = circuit.subcircuits[name];
    defs[name] = { numQubits: def.numQubits, columns: def.columns };
  }
  return { numQubits: circuit.numQubits, columns: circuit.columns, defs };
}

export function boxNames(columns) {
  const names = new Set();
  for (const column of columns) for (const g of column.gates) if (g.subcircuit !== undefined) names.add(g.subcircuit);
  return names;
}

// Definition names in dependency order (a definition after everything it uses).
export function definitionOrder(defs) {
  const order = [];
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name) || !defs[name]) return;
    seen.add(name);
    for (const dep of boxNames(defs[name].columns)) visit(dep);
    order.push(name);
  };
  for (const name of Object.keys(defs).sort()) visit(name);
  return order;
}

// Names `columns` use at any depth within `defs`.
export function usedClosure(columns, defs) {
  const out = new Set();
  const visit = (name) => {
    if (out.has(name) || !defs[name]) return;
    out.add(name);
    for (const dep of boxNames(defs[name].columns)) visit(dep);
  };
  for (const name of boxNames(columns)) visit(name);
  return out;
}

// Construct the Circuit (validating every layout). Definitions no longer used are dropped.
export function buildCircuit(raw) {
  const used = usedClosure(raw.columns, raw.defs);
  const built = {};
  for (const name of definitionOrder(raw.defs)) {
    if (!used.has(name)) continue;
    const own = {};
    for (const dep of usedClosure(raw.defs[name].columns, raw.defs)) own[dep] = built[dep];
    built[name] = new Circuit({ numQubits: raw.defs[name].numQubits, columns: raw.defs[name].columns, subcircuits: own });
  }
  return new Circuit({ numQubits: raw.numQubits, columns: raw.columns, subcircuits: built });
}

// Scope helpers: scope null is the root, a name is that definition.
export function scopeColumns(raw, scope) {
  return scope === null ? raw.columns : raw.defs[scope].columns;
}

export function withScopeColumns(raw, scope, columns) {
  if (scope === null) return { ...raw, columns };
  return { ...raw, defs: { ...raw.defs, [scope]: { ...raw.defs[scope], columns } } };
}

// Scopes in repair order: definitions the root uses (dependencies first), then the root.
export function scopeOrder(raw) {
  const used = usedClosure(raw.columns, raw.defs);
  return [...definitionOrder(raw.defs).filter((n) => used.has(n)), null];
}

// Files written before boxes could expand let other gates share a wide collapsed box's
// column: the column ran max(W) steps and its plain gates ran in the first one. Expanding
// every collapsed box of such a column and inserting max(W) - 1 empty spacer columns after it
// reproduces that schedule step for step. Columns that already use expanded boxes are
// returned untouched (any conflict there is a real error).
export function migrateLegacyLayout(columns, table) {
  if (columns.some((col) => col.gates.some((g) => g.expanded))) return columns;
  const widthOf = widthTable(table);
  const out = [];
  for (const column of columns) {
    const wide = column.gates.filter((g) => g.subcircuit !== undefined && widthOf(g.subcircuit) > 1);
    if (wide.length === 0 || column.gates.length === 1) { out.push(column); continue; }
    out.push(new GateColumn({ gates: column.gates.map((g) => (wide.includes(g) ? withExpanded(g, true) : g)) }));
    const steps = Math.max(...wide.map((g) => widthOf(g.subcircuit)));
    for (let k = 1; k < steps; k++) out.push(EMPTY);
  }
  return out;
}
