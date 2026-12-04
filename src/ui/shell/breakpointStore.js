// =============================================================================
// src/ui/shell/breakpointStore.js
// -----------------------------------------------------------------------------
// Persists breakpoints per circuit in a localStorage-shaped store. The key is a
// hash of the circuit's canonical JSON; the newest MAX_CIRCUITS keys are kept.
// Every failure degrades to a no-op.
// =============================================================================

import { STORAGE_KEYS } from './storageKeys.js';

export const BREAKPOINT_PREFIX = STORAGE_KEYS.breakpointsPrefix;
export const BREAKPOINT_INDEX = STORAGE_KEYS.breakpointsIndex;
export const MAX_CIRCUITS = 20;

// FNV-1a over UTF-16 code units; stable and cheap, not cryptographic.
export function circuitKey(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

const isEmpty = (data) => !data || ((data.steps?.length ?? 0) === 0 && (data.conditions?.length ?? 0) === 0);

export function createBreakpointStore(storage) {
  const readIndex = () => { try { const v = JSON.parse(storage.getItem(BREAKPOINT_INDEX)); return Array.isArray(v) ? v : []; } catch { return []; } };
  return {
    load(key) {
      try {
        const data = JSON.parse(storage.getItem(BREAKPOINT_PREFIX + key));
        if (!data || typeof data !== 'object') return null;
        const objects = (list) => (Array.isArray(list) ? list.filter((e) => e !== null && typeof e === 'object') : []);
        return { steps: objects(data.steps), conditions: objects(data.conditions) };
      } catch { return null; }
    },
    remove(key) {
      try {
        storage.removeItem(BREAKPOINT_PREFIX + key);
        storage.setItem(BREAKPOINT_INDEX, JSON.stringify(readIndex().filter((k) => k !== key)));
      } catch { /* storage unavailable */ }
    },
    save(key, data) {
      try {
        const index = readIndex().filter((k) => k !== key);
        if (isEmpty(data)) { storage.removeItem(BREAKPOINT_PREFIX + key); storage.setItem(BREAKPOINT_INDEX, JSON.stringify(index)); return; }
        index.push(key);
        while (index.length > MAX_CIRCUITS) storage.removeItem(BREAKPOINT_PREFIX + index.shift());
        storage.setItem(BREAKPOINT_PREFIX + key, JSON.stringify(data));
        storage.setItem(BREAKPOINT_INDEX, JSON.stringify(index));
      } catch { /* storage unavailable or full */ }
    },
  };
}

export const breakpointStore = Object.freeze({
  BREAKPOINT_PREFIX,
  BREAKPOINT_INDEX,
  MAX_CIRCUITS,
  circuitKey,
  createBreakpointStore,
});
