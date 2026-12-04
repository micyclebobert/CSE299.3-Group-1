// =============================================================================
// src/ui/shell/StatusBar.js
// -----------------------------------------------------------------------------
// Bottom status bar. update() rebuilds the buttons only when the item model
// changed; clicking an item runs its command through the injected registry.
// =============================================================================

import { statusBarItems } from './statusBarItems.js';

export function StatusBar(el, registry, getInfo, { doc = document, getContext = () => ({}) } = {}) {
  let signature = '';
  function update() {
    const items = statusBarItems(getInfo());
    const next = JSON.stringify(items);
    if (next === signature) return false;
    signature = next;
    el.textContent = '';
    for (const item of items) {
      const btn = doc.createElement('button');
      btn.className = 'statusbar-item' + (item.id === 'message' ? ' statusbar-message' : '') + (item.warn ? ' statusbar-warn' : '');
      btn.dataset.item = item.id;
      btn.textContent = item.text;
      btn.title = item.title;
      el.appendChild(btn);
    }
    return true;
  }
  el.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.statusbar-item');
    if (!btn) return;
    const item = statusBarItems(getInfo()).find((it) => it.id === btn.dataset.item);
    if (item && registry.has(item.command)) registry.run(item.command, getContext());
  });
  return { update };
}
