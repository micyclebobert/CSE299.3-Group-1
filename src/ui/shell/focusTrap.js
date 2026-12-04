// =============================================================================
// src/ui/shell/focusTrap.js
// -----------------------------------------------------------------------------
// Keeps Tab / Shift+Tab inside a modal root while it is open. Returns release().
// Restoring focus to the previously focused element stays with the dialog owner.
// DOM-only; the root is injected, nothing is read from globals.
// =============================================================================

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.hidden);
}

export function trapFocus(root, { doc = document } = {}) {
  const onKey = (ev) => {
    if (ev.key !== 'Tab') return;
    const items = focusableIn(root);
    if (items.length === 0) { if (ev.preventDefault) ev.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = doc.activeElement;
    const outside = !active || typeof root.contains !== 'function' || !root.contains(active);
    if (ev.shiftKey && (active === first || outside)) { if (ev.preventDefault) ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && (active === last || outside)) { if (ev.preventDefault) ev.preventDefault(); first.focus(); }
  };
  if (typeof root.addEventListener === 'function') root.addEventListener('keydown', onKey);
  return () => { if (typeof root.removeEventListener === 'function') root.removeEventListener('keydown', onKey); };
}

export const focusTrap = Object.freeze({
  focusableIn,
  trapFocus,
});
