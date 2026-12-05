// =============================================================================
// src/ui/shell/unloadGuard.js
// -----------------------------------------------------------------------------
// Asks the browser to confirm before the page is reloaded, closed or left while
// the open circuit has unsaved changes. The browser shows its own generic
// prompt (custom text is ignored by modern browsers). `isDirty` is injected so
// the guard stays independent of the Library. Returns a function that removes
// the listener. DOM-only (the window is injected).
// =============================================================================

export function unloadGuard(win, isDirty) {
  const onBeforeUnload = (ev) => {
    if (!isDirty()) return;
    ev.preventDefault();
    ev.returnValue = '';
  };
  win.addEventListener('beforeunload', onBeforeUnload);
  return () => win.removeEventListener('beforeunload', onBeforeUnload);
}
