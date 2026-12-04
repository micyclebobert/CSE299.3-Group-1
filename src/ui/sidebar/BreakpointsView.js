// =============================================================================
// src/ui/sidebar/BreakpointsView.js
// -----------------------------------------------------------------------------
// Run & Debug side-bar view, VS Code style: one list of column and conditional
// breakpoints (enable checkbox, label, remove), "Add conditional…", "Disable
// all" / "Enable all" and "Remove all". Clicking a label seeks there. The
// shared ConditionBuilder is hosted here (hidden until asked for).
// =============================================================================

import { ConditionBuilder } from '../panel/ConditionBuilder.js';

export function BreakpointsView(rootEl, app, { doc = document } = {}) {
  const make = (tag, className, text) => {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const button = (id, text, title, onClick) => {
    const b = make('button', '', text);
    b.type = 'button';
    b.id = id;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const toolbar = make('div', 'breakpoint-toolbar');
  const add = button('btn-add-conditional-breakpoint', 'Add conditional…', 'Pause the run when a condition on the state holds, for example a row being |1⟩', () => openBuilder());
  const toggleAll = button('btn-toggle-all-breakpoints', 'Disable all', 'Disable every breakpoint without removing them', () => { app.setAllBreakpointsEnabled(!allEnabled()); });
  const clear = button('btn-clear-breakpoints', 'Remove all', 'Remove every breakpoint; this cannot be undone', () => { app.clearAllBreakpoints(); app.notify(); });
  for (const b of [add, toggleAll, clear]) toolbar.appendChild(b);
  const host = make('div', 'breakpoint-builder');
  host.style.display = 'none';
  const builder = ConditionBuilder({
    doc, getNumQubits: () => app.numQubits, applyLabel: 'Add breakpoint',
    onSubmit: (condition) => { if (app.addConditionalBreakpoint(condition)) closeBuilder(); },
    onCancel: () => closeBuilder(),
  });
  host.appendChild(builder.el);
  const list = make('div', 'breakpoint-list');
  list.id = 'run-debug-list';
  for (const e of [toolbar, host, list]) rootEl.appendChild(e);

  const allEnabled = () => app.getBreakpointList().every((b) => b.enabled);
  function openBuilder(condition = null) {
    builder.reset(condition);
    host.style.display = '';
  }
  function closeBuilder() { host.style.display = 'none'; }

  function row(bp) {
    const r = make('div', 'breakpoint-row' + (bp.enabled ? '' : ' breakpoint-disabled'));
    const check = make('input', 'breakpoint-check');
    check.type = 'checkbox';
    check.checked = bp.enabled;
    check.setAttribute('aria-label', `Enable ${bp.label}`);
    check.title = bp.enabled ? 'Untick to ignore this breakpoint without removing it' : 'Tick to enable this breakpoint again';
    check.addEventListener('change', () => { app.setBreakpointEnabled(bp.id, !bp.enabled); });
    const label = make('span', 'breakpoint-label', bp.label);
    label.title = 'Jump the debugger to this breakpoint (needs a debug run in progress)';
    label.addEventListener('click', () => { app.seekToBreakpoint(bp.id); });
    const remove = make('button', 'breakpoint-remove', '×');
    remove.type = 'button';
    remove.title = `Remove breakpoint ${bp.label}`;
    remove.setAttribute('aria-label', `Remove ${bp.label}`);
    remove.addEventListener('click', () => { app.removeBreakpointById(bp.id); });
    for (const e of [check, label, remove]) r.appendChild(e);
    return r;
  }

  let lastKey = null;
  function refresh() {
    const items = app.getBreakpointList();
    const key = JSON.stringify(items);
    if (key === lastKey) return;
    lastKey = key;
    list.textContent = '';
    if (items.length === 0) list.appendChild(make('div', 'breakpoint-empty', 'No breakpoints. Click the strip above a column number to add one, or use "Add conditional…".'));
    for (const bp of items) list.appendChild(row(bp));
    toggleAll.textContent = items.length > 0 && allEnabled() ? 'Disable all' : 'Enable all';
    toggleAll.title = toggleAll.textContent === 'Disable all' ? 'Disable every breakpoint without removing them' : 'Enable every breakpoint';
    toggleAll.disabled = items.length === 0;
    clear.disabled = items.length === 0;
  }
  refresh();
  return { refresh, list, add, toggleAll, clear, builder, host, openBuilder, closeBuilder };
}
