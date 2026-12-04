// =============================================================================
// src/ui/shell/circuitStore.js
// -----------------------------------------------------------------------------
// Saved circuit documents (the Library "Circuits" list). Items are
// { name, circuit (canonical JSON string), qubits, savedAt }, newest first.
// The pure helpers work on arrays; circuitStore(storage) persists them under
// STORAGE_KEYS.circuits in an injected localStorage-shaped store.
// =============================================================================

import { STORAGE_KEYS } from './storageKeys.js';

const valid = (it) => it && typeof it.name === 'string' && it.name !== '' && typeof it.circuit === 'string';

export function parseCircuits(raw) {
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(valid).map((it) => ({
      name: it.name, circuit: it.circuit,
      qubits: Number.isInteger(it.qubits) ? it.qubits : 0,
      savedAt: Number.isFinite(it.savedAt) ? it.savedAt : 0,
    }));
  } catch {
    return [];
  }
}

export function withCircuit(items, name, circuit, qubits, savedAt) {
  return [{ name, circuit, qubits, savedAt }, ...items.filter((it) => it.name !== name)];
}

export function withoutCircuit(items, name) {
  return items.filter((it) => it.name !== name);
}

// Returns null when `from` is missing or `to` is already taken by another item.
export function withRenamedCircuit(items, from, to) {
  if (!items.some((it) => it.name === from)) return null;
  if (from !== to && items.some((it) => it.name === to)) return null;
  return items.map((it) => (it.name === from ? { ...it, name: to } : it));
}

export function circuitStore(storage, { now = () => Date.now() } = {}) {
  const read = () => { try { return parseCircuits(storage.getItem(STORAGE_KEYS.circuits)); } catch { return []; } };
  const write = (items) => {
    try { storage.setItem(STORAGE_KEYS.circuits, JSON.stringify(items)); return true; } catch { return false; }
  };
  return {
    list: read,
    get: (name) => read().find((it) => it.name === name) ?? null,
    has: (name) => read().some((it) => it.name === name),
    save: (name, circuit, qubits) => write(withCircuit(read(), name, circuit, qubits, now())),
    remove: (name) => write(withoutCircuit(read(), name)),
    rename(from, to) {
      const next = withRenamedCircuit(read(), from, to);
      return next !== null && write(next);
    },
  };
}
