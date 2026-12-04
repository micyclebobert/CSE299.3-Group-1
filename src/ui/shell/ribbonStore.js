import { ribbonModes } from '../../canvas/ribbonItems.js';

export const RIBBON_STORAGE_KEY = 'simqc-ribbon-v1';

// Persists the state-ribbon mode. `storage` needs getItem/setItem (injectable for tests).
export function ribbonStore(storage) {
  return {
    load() {
      try {
        const value = storage.getItem(RIBBON_STORAGE_KEY);
        return ribbonModes.includes(value) ? value : 'off';
      } catch { return 'off'; }
    },
    save(mode) {
      try { storage.setItem(RIBBON_STORAGE_KEY, mode); } catch { /* storage unavailable */ }
    },
  };
}
