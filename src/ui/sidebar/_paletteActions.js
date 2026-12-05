// =============================================================================
// src/ui/sidebar/_paletteActions.js
// -----------------------------------------------------------------------------
// Pointer and key actions on the Gates palette buttons: double-click opens a
// user subcircuit for editing (or an editable copy of a built-in one);
// right-click or Delete removes a user subcircuit. DOM-only.
// =============================================================================

import { isUserEntryName, userEntryLabel } from '../../editor/subcircuitLibrary.js';

export function bindPaletteActions(paletteEl, app, { open, openBuiltin, remove }) {
  if (!paletteEl) return;
  const userButton = (ev) => {
    const btn = ev.target.closest && ev.target.closest('button[data-name]');
    return btn && isUserEntryName(btn.dataset.name) ? btn : null;
  };
  paletteEl.addEventListener('dblclick', (ev) => {
    const btn = ev.target.closest('button[data-name]');
    if (!btn) return;
    if (isUserEntryName(btn.dataset.name)) { open(userEntryLabel(btn.dataset.name)); return; }
    const entry = app.findEntry(btn.dataset.name);
    if (entry && entry.builtin) openBuiltin(entry);
  });
  paletteEl.addEventListener('contextmenu', (ev) => {
    const btn = userButton(ev);
    if (!btn) return;
    ev.preventDefault();
    remove(userEntryLabel(btn.dataset.name));
  });
  // Keyboard equivalent of right-click: Delete on a focused user subcircuit button.
  paletteEl.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Delete') return;
    const btn = userButton(ev);
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    remove(userEntryLabel(btn.dataset.name));
  });
}
