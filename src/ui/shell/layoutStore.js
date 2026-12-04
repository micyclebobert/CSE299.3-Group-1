// =============================================================================
// src/ui/shell/layoutStore.js
// -----------------------------------------------------------------------------
// Auto-persistence of panel geometry through PanelModel.saveLayout/loadLayout.
// Storage is injected (localStorage-shaped); every failure degrades to a no-op.
// =============================================================================

import { STORAGE_KEYS } from './storageKeys.js';

export const AUTO_LAYOUT_KEY = STORAGE_KEYS.layout;

export function restoreLayout(storage, panelModel, key = AUTO_LAYOUT_KEY) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return false;
    return panelModel.loadLayout(JSON.parse(raw)) !== false;
  } catch {
    return false;
  }
}

// Returns save(): writes only when the serialized layout changed since the last write.
export function createLayoutAutosave(storage, panelModel, key = AUTO_LAYOUT_KEY) {
  let last = null;
  return function save() {
    try {
      const json = JSON.stringify(panelModel.saveLayout());
      if (json === last) return false;
      storage.setItem(key, json);
      last = json;
      return true;
    } catch {
      return false;
    }
  };
}

export const layoutStore = Object.freeze({
  AUTO_LAYOUT_KEY,
  restoreLayout,
  createLayoutAutosave,
});
