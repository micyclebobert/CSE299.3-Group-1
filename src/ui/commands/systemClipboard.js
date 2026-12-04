// =============================================================================
// src/ui/commands/systemClipboard.js
// -----------------------------------------------------------------------------
// Best-effort bridge to the system clipboard (navigator.clipboard). Every
// failure (no API, permission denied, insecure context) resolves quietly:
// write -> false, read -> null. The navigator is injectable for tests.
// =============================================================================

export function systemClipboard(nav = typeof navigator === 'undefined' ? null : navigator) {
  const api = nav && nav.clipboard ? nav.clipboard : null;
  return {
    async write(text) {
      try {
        if (!api || typeof api.writeText !== 'function') return false;
        await api.writeText(text);
        return true;
      } catch { return false; }
    },
    async read() {
      try {
        if (!api || typeof api.readText !== 'function') return null;
        const text = await api.readText();
        return typeof text === 'string' && text !== '' ? text : null;
      } catch { return null; }
    },
  };
}
