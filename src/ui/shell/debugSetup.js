// =============================================================================
// src/ui/shell/debugSetup.js
// -----------------------------------------------------------------------------
// Wires every debugger-only piece of UI: the Run & Debug side bar view, the
// floating debug bar and breakpoint persistence. Returns null when the optional
// debugger leaf is absent, so none of it is created. DOM access goes through
// the injected doc.
// =============================================================================

import { DebugBar } from '../canvas/DebugBar.js';
import { BreakpointsView } from '../sidebar/BreakpointsView.js';
import { breakpointPersistence } from './breakpointPersistence.js';

export function debugSetup(app, { registry, storage, doc, sidebar }) {
  if (typeof app.hasDebugger !== 'function' || !app.hasDebugger()) return null;
  sidebar.register({ id: 'debug', title: 'Run & Debug', icon: '⏯' });
  const dock = doc.getElementById('debug-bar');
  const bar = dock ? DebugBar(dock, registry, app, { doc }) : null;
  const viewEl = doc.getElementById('sidebar-view-debug');
  const view = viewEl ? BreakpointsView(viewEl, app, { doc }) : null;
  const persist = breakpointPersistence(app, storage);
  app.onRender(() => { if (bar) bar.refresh(); if (view) view.refresh(); persist.sync(); });
  return { breakpoints: view, restore: () => persist.restore() };
}
