// =============================================================================
// src/editor/subcircuitLibrary.js
// -----------------------------------------------------------------------------
// Pure data helpers for user-saved circuits that double as palette
// subcircuits. A library item is { name, circuit } where `circuit` is the
// canonical v1 JSON string. Items become palette entries whose `definition`
// is the circuit's gates, row-normalized (top used row = 0) with empty
// columns dropped. No DOM, no storage access.
// =============================================================================

import { CATEGORY_SUBCIRCUITS } from './gatePalette.js';

export const USER_ENTRY_PREFIX = 'user:';
export const LIBRARY_FORMAT = 'simqc-subcircuit-library';

function gateRows(gate) {
  const rows = [gate.target];
  if (gate.target2 !== undefined) rows.push(gate.target2);
  for (const c of gate.controls) rows.push(c.row);
  return rows;
}

export function circuitToDefinition(circuit) {
  const used = circuit.columns.filter((col) => col.gates.length > 0);
  let minRow = Infinity;
  for (const col of used) {
    for (const gate of col.gates) minRow = Math.min(minRow, ...gateRows(gate));
  }
  const definition = [];
  used.forEach((col, column) => {
    for (const gate of col.gates) {
      const step = { name: gate.name, target: gate.target - minRow, controls: gate.controls.map((c) => ({ row: c.row - minRow, on: c.on })), column };
      if (gate.target2 !== undefined) step.target2 = gate.target2 - minRow;
      if (gate.thetaRad !== undefined) step.thetaRad = gate.thetaRad;
      definition.push(step);
    }
  });
  return definition;
}

export function definitionArity(definition) {
  let maxRow = -1;
  for (const g of definition) maxRow = Math.max(maxRow, ...gateRows(g));
  return maxRow + 1;
}

export function hasGates(circuit) {
  return Boolean(circuit) && circuit.columns.some((col) => col.gates.length > 0);
}

export function isUserEntryName(name) {
  return typeof name === 'string' && name.startsWith(USER_ENTRY_PREFIX);
}

export function userEntryLabel(name) {
  return isUserEntryName(name) ? name.slice(USER_ENTRY_PREFIX.length) : name;
}

export function libraryEntry(name, circuit) {
  const definition = circuitToDefinition(circuit);
  return Object.freeze({
    name: USER_ENTRY_PREFIX + name,
    label: name,
    category: CATEGORY_SUBCIRCUITS,
    parameterized: false,
    arity: definitionArity(definition),
    controls: 0,
    antiControls: 0,
    subcircuit: true,
    user: true,
    definition,
  });
}

export function normalizeName(raw) {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
}

export function withItem(items, name, circuitJson) {
  const next = items.filter((it) => it.name !== name);
  next.push({ name, circuit: circuitJson });
  next.sort((a, b) => a.name.localeCompare(b.name));
  return next;
}

export function withoutItem(items, name) {
  return items.filter((it) => it.name !== name);
}

export function parseLibrary(raw) {
  if (!raw) return [];
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const items = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
  if (!items) throw new Error('subcircuit library must be an array or { items: [] }');
  const out = [];
  for (const it of items) {
    const name = normalizeName(it && it.name);
    if (!name) continue;
    const circuit = typeof it.circuit === 'string' ? it.circuit : JSON.stringify(it.circuit);
    if (typeof circuit !== 'string') continue;
    out.push({ name, circuit });
  }
  return out;
}

export function serializeLibrary(items) {
  return JSON.stringify({ format: LIBRARY_FORMAT, version: 1, items: items.map((it) => ({ name: it.name, circuit: JSON.parse(it.circuit) })) }, null, 2);
}

export function subcircuitLibrary() {
  return { circuitToDefinition, libraryEntry, parseLibrary, serializeLibrary, withItem, withoutItem };
}
