// =============================================================================
// src/ui/shell/isEditableTarget.js
// -----------------------------------------------------------------------------
// True when a keyboard event originates from a control that owns its own key
// handling (text fields, dialogs, optionally buttons and focusable containers), so global shortcuts must
// not preventDefault() it. Duck-typed so it stays testable without a DOM.
// =============================================================================

const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const PAGE_TAGS = new Set(['CANVAS', 'BODY', 'HTML']);

export function isEditableTarget(ev, { includeButtons = false } = {}) {
  const target = ev && ev.target;
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (TEXT_TAGS.has(tag)) return true;
  if (target.isContentEditable === true) return true;
  if (includeButtons && tag === 'BUTTON') return true;
  // Strict bindings steal arrows, Space and Delete: leave focusable containers (scrollable panels, glossary
  // terms, table rows, role=button spans) to their own handling. Only the page and the canvas are left over.
  if (includeButtons && !PAGE_TAGS.has(tag) && typeof target.getAttribute === 'function'
    && (target.getAttribute('tabindex') !== null || target.getAttribute('role') === 'button')) return true;
  if (typeof target.closest === 'function' && target.closest('dialog') !== null) return true;
  return false;
}
