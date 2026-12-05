// =============================================================================
// src/ui/shell/saveMenuButton.js
// -----------------------------------------------------------------------------
// The small arrow after the toolbar's Save button: opens the shared ContextMenu
// with the commands named in its data-menu-commands attribute (Save As…,
// Save as Subcircuit…). Click or ArrowDown opens it, below the button. Titles,
// shortcuts and enabled state come from the CommandRegistry. DOM-only.
// =============================================================================

export function saveMenuButton(buttonEl, registry, { openMenu }) {
  if (!buttonEl) return null;
  const ids = () => (buttonEl.dataset.menuCommands ?? '').split(/\s+/).filter((id) => registry.has(id));
  function open() {
    const items = ids().map((id) => ({ command: id }));
    if (items.length === 0) return;
    const rect = buttonEl.getBoundingClientRect();
    buttonEl.setAttribute('aria-expanded', 'true');
    openMenu(items, rect.left, rect.bottom + 2);
    buttonEl.ownerDocument.addEventListener('focusin', () => { buttonEl.setAttribute('aria-expanded', 'false'); }, { once: true });
  }
  buttonEl.addEventListener('click', open);
  buttonEl.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowDown') { ev.preventDefault(); open(); } });
  return { open };
}
