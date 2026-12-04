// =============================================================================
// src/ui/learn/welcomeStore.js
// -----------------------------------------------------------------------------
// Persists the "Show Welcome on startup" preference. Defaults to true; storage
// failures (private mode, quota) fall back to the default silently.
// =============================================================================

const KEY = 'simqc.welcome.startup';

export function welcomeStore(storage) {
  return {
    showOnStartup() {
      try { return !storage || storage.getItem(KEY) !== '0'; } catch { return true; }
    },
    setShowOnStartup(show) {
      try { if (storage) storage.setItem(KEY, show ? '1' : '0'); } catch { /* preference is best-effort */ }
    },
  };
}
