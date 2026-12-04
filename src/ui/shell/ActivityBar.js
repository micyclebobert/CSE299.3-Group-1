// =============================================================================
// src/ui/shell/ActivityBar.js
// -----------------------------------------------------------------------------
// Vertical icon strip bound to a SidebarViews registry. Renders one button per
// registered view, shows only the active view's element and mirrors its title.
// Clicking the already-active icon calls onActiveClick (collapse/expand).
// =============================================================================

export function ActivityBar(containerEl, views, { doc = document, titleEl = null, onActiveClick } = {}) {
  function sync() {
    for (const view of views.list()) {
      const el = doc.getElementById(view.elementId);
      if (el) el.hidden = view.id !== views.activeId;
    }
    for (const btn of containerEl.querySelectorAll('.activity-item')) {
      const on = btn.dataset.view === views.activeId;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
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
      btn.title = view.title;
      btn.setAttribute('aria-label', view.title);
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
  });
  views.onChange(sync);
  render();
  return { render, sync };
}
