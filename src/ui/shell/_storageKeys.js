// =============================================================================
// src/ui/shell/_storageKeys.js
// -----------------------------------------------------------------------------
// The single place that names every localStorage key SimQC writes. All keys
// start with "simqc." and carry a version. migrateStorage() moves data from the
// pre-consolidation keys once (a marker key records that it ran). Storage is
// injected (localStorage-shaped); every failure degrades to a no-op.
// =============================================================================

export const STORAGE_PREFIX = 'simqc.';

export const STORAGE_KEYS = Object.freeze({
  layout: 'simqc.layout.v2',
  circuits: 'simqc.circuits.v1',
  subcircuits: 'simqc.subcircuits.v1',
  theme: 'simqc.theme.v1',
  ribbon: 'simqc.ribbon.v1',
  breakpointsPrefix: 'simqc.breakpoints.v1.',
  breakpointsIndex: 'simqc.breakpoints.index.v1',
  welcome: 'simqc.welcome.startup.v1',
  walkthroughPrefix: 'simqc.walkthrough.v1.',
  aiModel: 'simqc.ai.model.v1',
  aiProviders: 'simqc.ai.providers.v1',
  aiProvider: 'simqc.ai.provider.v1',
  aiModels: 'simqc.ai.models.v1',
  migrated: 'simqc.migrated.v1',
});

// [old key, new key] for single-value keys.
const RENAMED = Object.freeze([
  ['simqc.layout.auto.v2', STORAGE_KEYS.layout],
  ['simqc-subcircuits-v1', STORAGE_KEYS.subcircuits],
  ['simqc.theme', STORAGE_KEYS.theme],
  ['simqc-ribbon-v1', STORAGE_KEYS.ribbon],
  ['simqc.welcome.startup', STORAGE_KEYS.welcome],
  ['simqc-ai-model', STORAGE_KEYS.aiModel],
]);
// Old key families moved to a new prefix (needs enumerable storage; plain stores skip them).
const RENAMED_PREFIXES = Object.freeze([['simqc.walkthrough.', STORAGE_KEYS.walkthroughPrefix]]);
// Keys that held data now owned by another mechanism and are simply dropped.
const DROPPED = Object.freeze(['simqc-layout-v1']);
const LEGACY_CIRCUIT = 'simqc-circuit-v1';

const read = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };

function moveKey(storage, from, to) {
  if (from === to) return;
  const value = read(storage, from);
  if (value === null || value === undefined) return;
  if (read(storage, to) === null) storage.setItem(to, value);
  storage.removeItem(from);
}

function moveLegacyCircuit(storage) {
  const raw = read(storage, LEGACY_CIRCUIT);
  if (raw === null || raw === undefined) return;
  try {
    const payload = JSON.parse(raw);
    const circuit = typeof payload.circuit === 'string' ? payload.circuit : null;
    const existing = read(storage, STORAGE_KEYS.circuits);
    if (circuit && existing === null) {
      const qubits = Number.isInteger(payload.numQubits) ? payload.numQubits : (JSON.parse(circuit).numQubits ?? 1);
      storage.setItem(STORAGE_KEYS.circuits, JSON.stringify([{ name: 'Saved circuit', circuit, qubits, savedAt: Date.now() }]));
    }
  } catch { /* an unreadable legacy circuit is dropped */ }
  storage.removeItem(LEGACY_CIRCUIT);
}

function movePrefixes(storage) {
  if (typeof storage.length !== 'number' || typeof storage.key !== 'function') return;
  const keys = [];
  for (let i = 0; i < storage.length; i++) keys.push(storage.key(i));
  for (const key of keys) {
    for (const [oldPrefix, newPrefix] of RENAMED_PREFIXES) {
      if (typeof key === 'string' && key.startsWith(oldPrefix) && !key.startsWith(newPrefix)) moveKey(storage, key, newPrefix + key.slice(oldPrefix.length));
    }
  }
}

// Returns true when it migrated (false if already done or storage failed).
export function migrateStorage(storage) {
  try {
    if (!storage || read(storage, STORAGE_KEYS.migrated) === '1') return false;
    for (const [from, to] of RENAMED) moveKey(storage, from, to);
    movePrefixes(storage);
    moveLegacyCircuit(storage);
    for (const key of DROPPED) storage.removeItem(key);
    storage.setItem(STORAGE_KEYS.migrated, '1');
    return true;
  } catch {
    return false;
  }
}

