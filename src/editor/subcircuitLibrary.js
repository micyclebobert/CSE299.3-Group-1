// =============================================================================
// src/editor/subcircuitLibrary.js
// -----------------------------------------------------------------------------
// Pure data helpers for user-saved circuits that double as palette
// subcircuits. A library item is { name, circuit } where `circuit` is the
// canonical v1 JSON string. Items become palette entries that place a single
// box referring to the saved circuit by name (rows and columns are kept as
// saved). No DOM, no storage access.
// =============================================================================

import { Circuit } from '../circuit/Circuit.js';
import { GateColumn } from '../circuit/GateColumn.js';
import { fromJson, toJson } from '../circuit/Serializer.js';
import { CATEGORY_SUBCIRCUITS } from './gateCatalog.js';
import { resolveDocumentSync } from './_definitionChange.js';

export const USER_ENTRY_PREFIX = 'user:';
const LIBRARY_FORMAT = 'simqc-subcircuit-library';

export function hasGates(circuit) {
  return Boolean(circuit) && circuit.columns.some((col) => col.gates.length > 0);
}

export function isUserEntryName(name) {
  return typeof name === 'string' && name.startsWith(USER_ENTRY_PREFIX);
}

export function userEntryLabel(name) {
  return isUserEntryName(name) ? name.slice(USER_ENTRY_PREFIX.length) : name;
}

// Palette entry for a saved circuit. Placing it drops one box that refers to
// the definition by name; the box spans every row of the saved circuit.
export function libraryEntry(name, circuit) {
  return Object.freeze({
    name: USER_ENTRY_PREFIX + name,
    label: name,
    category: CATEGORY_SUBCIRCUITS,
    parameterized: false,
    arity: circuit.numQubits,
    controls: 0,
    antiControls: 0,
    subcircuit: true,
    user: true,
    subcircuitName: name,
    rowSpan: circuit.numQubits,
    circuit,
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

export function isValidItem(item) {
  try { fromJson(item.circuit); return true; } catch { return false; }
}

/** Only the items whose circuit parses; corrupted entries are dropped. */
export function filterValidItems(items) {
  return items.filter(isValidItem);
}

/** Merge incoming items; unparseable ones are skipped and never replace existing items. */
export function mergeImported(items, incoming) {
  const valid = filterValidItems(incoming);
  let next = items;
  let replaced = 0;
  for (const it of valid) {
    if (next.some((x) => x.name === it.name)) replaced += 1;
    next = withItem(next, it.name, it.circuit);
  }
  return { items: next, imported: valid.length, skipped: incoming.length - valid.length, replaced };
}

export function serializeLibrary(items) {
  const entries = filterValidItems(items).map((it) => ({ name: it.name, circuit: JSON.parse(it.circuit) }));
  return JSON.stringify({ format: LIBRARY_FORMAT, version: 1, items: entries }, null, 2);
}

function parseItem(item) {
  try { return fromJson(item.circuit); } catch { return null; }
}

function usesBox(circuit, name) {
  return circuit.columns.some((col) => col.gates.some((g) => g.subcircuit === name));
}

/** Names of saved circuits whose own columns hold a box of `name`. */
export function referencesTo(items, name) {
  const users = [];
  for (const it of items) {
    if (it.name === name) continue;
    const circuit = parseItem(it);
    if (circuit && usesBox(circuit, name)) users.push(it.name);
  }
  return users.sort((a, b) => a.localeCompare(b));
}

/** What saving `name` with `newNumQubits` rows would change, for the warning. */
export function rowCountChange(items, name, newNumQubits) {
  const existing = items.find((it) => it.name === name);
  const old = existing ? parseItem(existing) : null;
  const from = old ? old.numQubits : null;
  const changed = from !== null && from !== newNumQubits;
  return { changed, from, to: newNumQubits, users: changed ? referencesTo(items, name) : [] };
}

function stripBoxes(circuit, name) {
  const columns = circuit.columns.map((col) => new GateColumn({ gates: col.gates.filter((g) => g.subcircuit !== name) }));
  const table = {};
  for (const [key, def] of Object.entries(circuit.subcircuits)) {
    if (key !== name) table[key] = stripBoxes(def, name);
  }
  return new Circuit({ numQubits: circuit.numQubits, columns, subcircuits: table });
}

/** Items with every box of `name` (and its definition) removed from the circuits that use it. */
export function removeReferences(items, name) {
  return items.map((it) => {
    if (it.name === name) return it;
    const circuit = parseItem(it);
    if (!circuit || !(usesBox(circuit, name) || circuit.subcircuits[name])) return it;
    return { name: it.name, circuit: toJson(stripBoxes(circuit, name)) };
  });
}

/** Every definition the saved circuit `name` needs, at any depth. */
export function dependencyClosure(items, name) {
  const item = items.find((it) => it.name === name);
  const circuit = item ? parseItem(item) : null;
  return circuit ? Object.keys(circuit.subcircuits).sort() : [];
}

/** Names that cannot be placed while editing `editing` (itself, or anything that contains it). */
export function blockedWhileEditing(items, editing) {
  if (!editing) return [];
  return items.filter((it) => it.name === editing || dependencyClosure(items, it.name).includes(editing)).map((it) => it.name);
}

/** Number of subcircuit boxes in the circuit's own columns and in every embedded definition. */
export function boxCount(circuit) {
  const own = (c) => c.columns.reduce((n, col) => n + col.gates.filter((g) => g.subcircuit !== undefined).length, 0);
  return own(circuit) + Object.values(circuit.subcircuits).reduce((n, def) => n + own(def), 0);
}

/**
 * Refresh embedded definitions from the library so edits to a saved subcircuit reach every box
 * that refers to it. A definition whose row count no longer matches cannot be refreshed, so its
 * boxes are removed. A refreshed definition that grew may no longer fit: every conflicting
 * instance is resolved by making room (never keeping stale definitions, never throwing).
 * -> { circuit, removedBoxes, repairs } (repairs: report entries from _definitionChange.js)
 */
export function refreshFromLibraryWithReport(circuit, items) {
  const replacements = {};
  for (const name of Object.keys(circuit.subcircuits)) {
    const item = items.find((it) => it.name === name);
    const fresh = item ? parseItem(item) : null;
    if (fresh && !fresh.isEqualTo(circuit.subcircuits[name])) replacements[name] = fresh;
  }
  if (Object.keys(replacements).length === 0) return { circuit, removedBoxes: 0, repairs: [] };
  try {
    const out = resolveDocumentSync(circuit, replacements);
    return { circuit: out.circuit, removedBoxes: Math.max(0, boxCount(circuit) - boxCount(out.circuit)), repairs: out.report };
  } catch {
    const stale = Object.keys(replacements).filter((n) => replacements[n].numQubits !== circuit.subcircuits[n].numQubits);
    const base = stale.reduce((c, name) => stripBoxes(c, name), circuit);
    return { circuit: base, removedBoxes: boxCount(circuit) - boxCount(base), repairs: [] };
  }
}

export function refreshFromLibrary(circuit, items) {
  return refreshFromLibraryWithReport(circuit, items).circuit;
}

export function subcircuitLibrary() {
  return { libraryEntry, parseLibrary, serializeLibrary, withItem, withoutItem, referencesTo, rowCountChange, removeReferences, dependencyClosure, blockedWhileEditing, refreshFromLibrary, refreshFromLibraryWithReport, boxCount };
}
