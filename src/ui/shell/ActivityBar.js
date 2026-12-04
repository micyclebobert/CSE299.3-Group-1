// =============================================================================
// src/ui/shell/ActivityBar.js
// -----------------------------------------------------------------------------
// Vertical icon strip bound to a SidebarViews registry. Renders one button per
// registered view, shows only the active view's element and mirrors its title.
// Clicking the already-active icon calls onActiveClick (collapse/expand); clicking another icon
// selects it and then calls onSelect (the shell reveals the side bar, e.g. the narrow-screen drawer).
// ARIA: a vertical tablist; each icon is a tab controlling its view's tabpanel (roving tabindex, arrow keys).
// =============================================================================

export function ActivityBar(containerEl, views, { doc = document, titleEl = null, onActiveClick, onSelect } = {}) {
  function sync() {
    for (const view of views.list()) {
      const el = doc.getElementById(view.elementId);
      if (el) el.hidden = view.id !== views.activeId;
    }
    for (const btn of containerEl.querySelectorAll('.activity-item')) {
      const on = btn.dataset.view === views.activeId;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.setAttribute('tabindex', on ? '0' : '-1');
    }
    const active = views.get(views.activeId);
    if (titleEl && active) titleEl.textContent = active.title;
  }

  function render() {
    containerEl.textContent = '';
    for (const view of views.list()) {
      const btn = doc.createElement('button');
      btn.className = 'activity-item';
      btn.dataset.view = view.id;
      btn.textContent = view.icon;
      btn.title = `${view.title} (click again to hide or show the side bar)`;
      btn.setAttribute('aria-label', view.title);
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', view.elementId);
      containerEl.appendChild(btn);
    }
    sync();
  }

  containerEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.activity-item');
    if (!btn) return;
    const id = btn.dataset.view;
    if (id === views.activeId) { if (typeof onActiveClick === 'function') onActiveClick(id); return; }
    views.select(id);
    if (typeof onSelect === 'function') onSelect(id);
  });

  containerEl.addEventListener('keydown', (ev) => {
    const all = [...containerEl.querySelectorAll('.activity-item')];
    const at = all.findIndex((b) => b.dataset.view === views.activeId);
    const step = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0;
    const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : step === 0 ? -1 : (at + step + all.length) % all.length;
    if (next < 0 || all.length === 0) return;
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    views.select(all[next].dataset.view);
    if (typeof all[next].focus === 'function') all[next].focus();
  });
  views.onChange(sync);
  render();
  return { render, sync };
}
