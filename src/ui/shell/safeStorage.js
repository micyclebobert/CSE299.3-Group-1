// =============================================================================
// src/ui/shell/safeStorage.js
// -----------------------------------------------------------------------------
// Resolves window.localStorage without throwing. Browsers with blocked storage
// throw SecurityError on the property access itself; callers get an inert store
// (reads return null, writes are dropped) so startup never depends on storage.
// =============================================================================

const inert = () => ({ getItem: () => null, setItem: () => {}, removeItem: () => {} });

export function safeStorage(win) {
  try {
    const storage = win && win.localStorage;
    return storage && typeof storage.getItem === 'function' ? storage : inert();
  } catch {
    return inert();
  }
}
