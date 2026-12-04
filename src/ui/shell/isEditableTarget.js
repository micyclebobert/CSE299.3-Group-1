// =============================================================================
// src/ui/shell/isEditableTarget.js
// -----------------------------------------------------------------------------
// True when a keyboard event originates from a control that owns its own key
// handling (text fields, dialogs, optionally buttons), so global shortcuts must
// not preventDefault() it. Duck-typed so it stays testable without a DOM.
// =============================================================================

const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isEditableTarget(ev, { includeButtons = false } = {}) {
  const target = ev && ev.target;
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (TEXT_TAGS.has(tag)) return true;
  if (target.isContentEditable === true) return true;
  if (includeButtons && tag === 'BUTTON') return true;
  if (typeof target.closest === 'function' && target.closest('dialog') !== null) return true;
  return false;
}
