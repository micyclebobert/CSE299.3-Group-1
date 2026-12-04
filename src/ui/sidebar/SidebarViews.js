// =============================================================================
// src/ui/sidebar/SidebarViews.js
// -----------------------------------------------------------------------------
// Pure registry of left side-bar views keyed by id. The first registered view is
// active initially. Views: { id, title, icon, elementId }. No DOM.
// =============================================================================

export class SidebarViews {
  constructor() {
    this._views = new Map();
    this._active = null;
    this._listeners = [];
  }

  register(view) {
    if (!view || typeof view.id !== 'string' || !view.id) throw new Error('Sidebar view needs an id');
    if (this._views.has(view.id)) throw new Error(`Duplicate sidebar view ${view.id}`);
    this._views.set(view.id, { title: view.id, icon: '?', elementId: `sidebar-view-${view.id}`, ...view });
    if (this._active === null) this._active = view.id;
    return this;
  }

  list() { return [...this._views.values()]; }

  get activeId() { return this._active; }

  get(id) { return this._views.get(id) ?? null; }

  select(id) {
    if (!this._views.has(id)) return false;
    this._active = id;
    for (const cb of this._listeners) cb(id);
    return true;
  }

  onChange(cb) { this._listeners.push(cb); }
}
