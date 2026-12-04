// =============================================================================
// src/ui/shell/Tabs.js
// -----------------------------------------------------------------------------
// Shared tab-strip behaviour for the right panel and the bottom panel. Tabs are
// `.tab[data-tab=name]` buttons; content is `#tab-<name>` inside the same panel.
// The strip scrolls horizontally (CSS) instead of collapsing into an overflow
// menu, so the active tab is scrolled into view. DOM-only; document is injected.
// =============================================================================

export function Tabs(stripEl, { doc = document, onShow } = {}) {
  const listeners = [];
  const tabs = () => [...stripEl.querySelectorAll('.tab[data-tab]')];

  function getActive() {
    const active = tabs().find((t) => t.classList.contains('active'));
    return active ? active.dataset.tab : null;
  }

  function activate(name) {
    const all = tabs();
    const target = all.find((t) => t.dataset.tab === name);
    if (!target) return false;
    const panel = stripEl.closest('.panel');
    for (const t of all) {
      const on = t === target;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    }
    for (const content of doc.querySelectorAll('.tab-content')) {
      if (panel && content.closest('.panel') !== panel) continue;
      const on = content.id === 'tab-' + name;
      content.classList.toggle('active', on);
      content.setAttribute('tabindex', on ? '0' : '-1');
      if (on && typeof target.setAttribute === 'function') target.setAttribute('aria-controls', content.id);
    }
    if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (typeof onShow === 'function') onShow(name);
    for (const cb of listeners) cb(name);
    return true;
  }

  stripEl.addEventListener('click', (ev) => {
    const tab = ev.target.closest('.tab[data-tab]');
    if (tab) activate(tab.dataset.tab);
  });

  stripEl.addEventListener('keydown', (ev) => {
    const all = tabs();
    const at = all.findIndex((t) => t.classList.contains('active'));
    let next = -1;
    if (ev.key === 'ArrowRight') next = (at + 1) % all.length;
    else if (ev.key === 'ArrowLeft') next = (at - 1 + all.length) % all.length;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = all.length - 1;
    if (next < 0 || all.length === 0) return;
    ev.preventDefault();
    activate(all[next].dataset.tab);
    if (typeof all[next].focus === 'function') all[next].focus();
  });

  return { activate, getActive, onChange: (cb) => { listeners.push(cb); } };
}
