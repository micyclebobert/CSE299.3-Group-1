// =============================================================================
// src/ui/shell/_ToolbarOverflow.js
// -----------------------------------------------------------------------------
// Keeps the editor toolbar on one row. Buttons inside `.toolbar-group`s are the
// collapsible items (last ones collapse first); those that do not fit are hidden
// and listed in a "More" menu whose entries are the very same registry commands
// (titles, shortcuts and enabled state come from the CommandRegistry through the
// shared ContextMenu). The fit rule itself is the pure toolbarFit(). Thin DOM
// view: document, window, registry and menu opener are injected.
// =============================================================================

import { toolbarFit } from './toolbarFit.js';

const ITEM_GAP = 2;

export function toolbarOverflow(toolbarEl, registry, { openMenu, doc = document, win = window } = {}) {
  if (typeof toolbarEl.querySelector !== 'function') return null;
  const commandByButton = new Map();
  for (const command of registry.list()) if (command.buttonId) commandByButton.set(command.buttonId, command.id);
  // A button may also carry data-menu-commands: it opens a menu of those commands (e.g. the Save arrow) and, when it
  // overflows, contributes them to "More" instead of itself.
  const menuCommandsOf = (el) => (el.dataset?.menuCommands ? el.dataset.menuCommands.split(/\s+/).filter((id) => registry.has(id)) : []);
  const items = [...toolbarEl.querySelectorAll('.toolbar-group > button')].filter((el) => commandByButton.has(el.id) || menuCommandsOf(el).length > 0);
  const zoomEl = toolbarEl.querySelector('.zoom-controls');
  const moreBtn = doc.createElement('button');
  moreBtn.type = 'button';
  moreBtn.id = 'btn-toolbar-more';
  moreBtn.className = 'toolbar-more';
  moreBtn.textContent = '⋯ More';
  moreBtn.title = 'More editor actions';
  moreBtn.setAttribute('aria-haspopup', 'menu');
  moreBtn.setAttribute('aria-expanded', 'false');
  moreBtn.hidden = true;
  toolbarEl.insertBefore(moreBtn, zoomEl);
  let lastWidth = -1;
  let hiddenItems = [];

  const groups = () => [...toolbarEl.querySelectorAll('.toolbar-group')];
  const sepBefore = (group) => (group.previousElementSibling?.classList.contains('toolbar-sep') ? group.previousElementSibling : null);

  function update(force = false) {
    const width = toolbarEl.clientWidth;
    if (!force && width === lastWidth) return;
    lastWidth = width;
    for (const el of [...items, ...groups()]) el.hidden = false;
    for (const group of groups()) { const sep = sepBefore(group); if (sep) sep.hidden = false; }
    moreBtn.hidden = true;
    if (!width) return;
    const widths = items.map((el) => el.offsetWidth);
    const margin = zoomEl ? zoomEl.style.marginLeft : '';
    if (zoomEl) zoomEl.style.marginLeft = '0';
    const first = toolbarEl.firstElementChild.getBoundingClientRect();
    const end = (zoomEl ?? toolbarEl.lastElementChild).getBoundingClientRect();
    if (zoomEl) zoomEl.style.marginLeft = margin;
    const natural = end.right - first.left;
    const fixed = natural - widths.reduce((a, b) => a + b, 0);
    moreBtn.hidden = false;
    const moreWidth = moreBtn.offsetWidth;
    moreBtn.hidden = true;
    const keep = toolbarFit(widths, width - fixed, { moreWidth, gap: ITEM_GAP });
    hiddenItems = items.slice(keep);
    if (!hiddenItems.length) return;
    for (const el of hiddenItems) el.hidden = true;
    for (const group of groups()) {
      if ([...group.children].every((el) => el.hidden)) { group.hidden = true; const sep = sepBefore(group); if (sep) sep.hidden = true; }
    }
    moreBtn.hidden = false;
  }

  function menuItems() {
    const out = [];
    let previousGroup = null;
    for (const el of hiddenItems) {
      const group = el.parentElement;
      if (previousGroup && group !== previousGroup) out.push({ separator: true });
      previousGroup = group;
      const own = menuCommandsOf(el);
      if (own.length > 0) out.push(...own.map((id) => ({ command: id })));
      else out.push({ command: commandByButton.get(el.id) });
    }
    return out;
  }

  function open() {
    const rect = moreBtn.getBoundingClientRect();
    moreBtn.setAttribute('aria-expanded', 'true');
    openMenu(menuItems(), rect.left, rect.bottom + 2);
    // ContextMenu restores focus to the opener on close; reflect the closed state on the next click/key.
    doc.addEventListener('focusin', () => { moreBtn.setAttribute('aria-expanded', 'false'); }, { once: true });
  }

  moreBtn.addEventListener('click', open);
  moreBtn.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowDown') { ev.preventDefault(); open(); } });
  if (typeof win.ResizeObserver === 'function') new win.ResizeObserver(() => update()).observe(toolbarEl);
  else win.addEventListener('resize', () => update());
  update(true);
  return { update: () => update(true), moreButton: moreBtn, hiddenIds: () => hiddenItems.map((el) => el.id) };
}

