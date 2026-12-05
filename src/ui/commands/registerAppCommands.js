// =============================================================================
// src/ui/commands/registerAppCommands.js
// -----------------------------------------------------------------------------
// Registers every toolbar and keyboard action as a command. Everything the
// commands touch is injected (app controller, canvas/placement views, library,
// and a click(selector) helper for actions owned by existing DOM controls).
// =============================================================================

import { registerEditCommands } from './registerEditCommands.js';

const ZOOM_STEP = 0.2;
const TABS = [
  ['state', 'State', 'bottom'], ['bloch', 'Bloch Spheres', 'bottom'], ['shots', 'Shots', 'bottom'], ['output', 'Output', 'bottom'],
  ['code', 'Code', 'bottom'], ['insights', 'Insights', 'bottom'],
];
const SIDEBAR_VIEWS = [['gates', 'Gates'], ['library', 'Library']];
const PANELS = [['left', 'Side Bar'], ['bottom', 'Bottom Panel'], ['right', 'Details Panel']];

export function registerAppCommands(registry, deps) {
  const { app, refresh, click, canvasUi, placement, library, clearPaletteSelection, palette, doc, sidebar, showPanel, ribbonStore, breakpointsView = () => null } = deps;
  // The debugger leaf is optional: without it no debug UI, command or breakpoint action registers.
  const hasDebugger = typeof app.hasDebugger === 'function' ? app.hasDebugger() : true;
  const reveal = (id) => { if (typeof showPanel === 'function') showPanel(id); };
  const add = (id, title, category, run, extra = {}) => registry.register({ id, title, category, run, ...extra });
  const press = (selector) => () => { click(selector); };
  const zoom = (delta) => () => { if (canvasUi.zoomAt) canvasUi.zoomAt(delta); };
  const move = (dx, dy) => () => { placement.moveCursor(dx, dy); };

  add('palette.open', 'Show All Commands', 'View', () => { palette.open(); }, { keybinding: ['Ctrl+Shift+P', 'F1'], scope: 'global' });

  add('circuit.simulate', 'Simulate', 'Circuit', () => { app.simulate(); refresh(); }, { buttonId: 'btn-simulate', bind: true, keybinding: 'Ctrl+Enter' });
  // Structural edits may need a decision (a dialog): refresh once the result has settled.
  const settle = (result) => { Promise.resolve(result).then(refresh); };
  const gridColumns = () => (typeof app.gridExtent === 'function' ? app.gridExtent() : (app.currentCircuit ? app.currentCircuit.columns.length : 0));
  add('circuit.addRow', 'Add Qubit Row', 'Circuit', () => { settle(app.insertRowAt(app.numQubits)); }, { buttonId: 'btn-add-row', bind: true });
  add('circuit.removeRow', 'Remove Last Qubit Row', 'Circuit', () => {
    const n = app.numQubits;
    if (n <= 1) { app.setStatus('Cannot remove the last qubit row.'); return; }
    settle(app.deleteRows(n - 1, n - 1));
  }, { buttonId: 'btn-remove-row', bind: true });
  add('circuit.addColumn', 'Add Column', 'Circuit', () => { settle(app.insertColumnAt(gridColumns())); }, { buttonId: 'btn-add-col', bind: true });
  add('circuit.removeColumn', 'Remove Last Column', 'Circuit', () => {
    const cols = gridColumns();
    if (cols <= 0) { app.setStatus('No columns to remove.'); return; }
    settle(app.deleteColumns(cols - 1, cols - 1));
  }, { buttonId: 'btn-remove-col', bind: true });
  const hasBoxes = () => app.hasSubcircuitBoxes?.() !== false;
  add('circuit.expandAll', 'Expand All Sub-circuits', 'Circuit', () => { settle(app.setAllBoxesExpanded(true)); }, { when: hasBoxes });
  add('circuit.collapseAll', 'Collapse All Sub-circuits', 'Circuit', () => { settle(app.setAllBoxesExpanded(false)); }, { when: hasBoxes });
  add('circuit.clear', 'Clear Circuit', 'Circuit', () => { app.clearCircuit(); refresh(); }, { buttonId: 'btn-clear', bind: true });
  add('circuit.new', 'New Circuit', 'File', () => { library().newCircuit(); }, { buttonId: 'btn-new-circuit', bind: true });
  // The in-app name prompt can already be showing (a second Ctrl+S must not stack another one).
  const saving = (fn) => () => { if (!doc.getElementById('save-dialog')?.open) fn(); };
  add('circuit.save', 'Save Circuit', 'File', saving(() => library().save()), { buttonId: 'btn-save-circuit', bind: true, keybinding: 'Ctrl+S', scope: 'global' });
  add('circuit.saveAs', 'Save As…', 'File', saving(() => library().saveCircuitAs()), { keybinding: 'Ctrl+Shift+S', scope: 'global' });
  add('circuit.saveSubcircuit', 'Save as Subcircuit…', 'File', saving(() => library().saveSubcircuit()));
  add('file.openCircuit', 'Open Saved Circuit…', 'File', () => { reveal('left'); if (sidebar) sidebar.select('library'); });
  add('library.exportSubcircuits', 'Export Subcircuits', 'File', () => { library().exportLibrary(); });
  add('library.importSubcircuits', 'Import Subcircuits…', 'File', () => { library().importFile(); });
  // Library list actions: run with { name } by the Library side bar, hidden from the palette.
  const named = (fn) => (ctx) => { fn(ctx.name); };
  const listed = { hidden: true, when: (ctx) => typeof ctx?.name === 'string' && ctx.name !== '' };
  add('library.openCircuit', 'Open Saved Circuit', 'File', named((n) => library().openCircuit(n)), listed);
  add('library.renameCircuit', 'Rename Saved Circuit', 'File', named((n) => library().renameCircuit(n)), listed);
  add('library.deleteCircuit', 'Delete Saved Circuit', 'File', named((n) => library().deleteCircuit(n)), listed);
  add('library.insertSubcircuit', 'Insert Subcircuit', 'File', named((n) => library().insert(n)), listed);
  add('library.editSubcircuit', 'Edit Subcircuit', 'File', named((n) => library().open(n)), listed);
  add('library.deleteSubcircuit', 'Delete Subcircuit', 'File', named((n) => library().remove(n)), listed);
  add('circuit.sample', 'Sample Shots', 'Circuit', () => { reveal('bottom'); click('#tabbtn-shots'); app.resample(); }, { buttonId: 'btn-sample', bind: true });
  add('circuit.measureOnce', 'Measure Once', 'Circuit', () => { reveal('bottom'); click('#tabbtn-shots'); click('#btn-measure-once'); }, { buttonId: 'btn-measure-once' });

  add('edit.undo', 'Undo', 'Edit', () => { app.undo(); refresh(); }, { buttonId: 'btn-undo', bind: true, keybinding: 'Ctrl+Z', when: () => app.canUndo });
  add('edit.redo', 'Redo', 'Edit', () => { app.redo(); refresh(); }, { buttonId: 'btn-redo', bind: true, keybinding: ['Ctrl+Shift+Z', 'Ctrl+Y'], when: () => app.canRedo });
  add('edit.deleteGate', 'Delete Selected Gate', 'Edit', () => {
    // A rectangle / row / column selection deletes every gate in it; a single gate keeps the classic path.
    if (!app.getSelectedCell?.() && app.selectionHasGates?.()) { app.deleteSelection(); refresh(); } else placement.deleteSelected();
  }, { keybinding: ['Delete', 'Backspace'], scope: 'strict' });
  add('edit.placeArmedGate', 'Place Armed Gate', 'Edit', () => { placement.placeArmed(); }, { keybinding: ['Enter', 'Space'], scope: 'strict' });
  add('edit.cancel', 'Cancel / Disarm Gate', 'Edit', () => {
    placement.cancel();
    app.dismissPastePreview?.();
    clearPaletteSelection();
    if (canvasUi.disarm) canvasUi.disarm();
  }, { keybinding: 'Escape', scope: 'global', preventDefault: false });
  add('edit.cursorUp', 'Move Cursor Up', 'Navigate', move(0, -1), { keybinding: 'ArrowUp', scope: 'strict' });
  add('edit.cursorDown', 'Move Cursor Down', 'Navigate', move(0, 1), { keybinding: 'ArrowDown', scope: 'strict' });
  add('edit.cursorLeft', 'Move Cursor Left', 'Navigate', move(-1, 0), { keybinding: 'ArrowLeft', scope: 'strict' });
  add('edit.cursorRight', 'Move Cursor Right', 'Navigate', move(1, 0), { keybinding: 'ArrowRight', scope: 'strict' });

  add('view.zoomIn', 'Zoom In', 'View', zoom(ZOOM_STEP), { buttonId: 'btn-zoom-in', bind: true, keybinding: ['=', '+'], scope: 'strict' });
  add('view.zoomOut', 'Zoom Out', 'View', zoom(-ZOOM_STEP), { buttonId: 'btn-zoom-out', bind: true, keybinding: '-', scope: 'strict' });
  add('view.zoomReset', 'Reset Zoom', 'View', () => { if (canvasUi.zoomReset) canvasUi.zoomReset(); }, { buttonId: 'btn-zoom-reset', bind: true, keybinding: '0', scope: 'strict' });
  add('view.cycleRibbon', 'View: Cycle State Ribbon', 'View', () => {
    const mode = app.cycleRibbonMode();
    if (ribbonStore) ribbonStore.save(mode);
    refresh();
  });
  add('view.toggleTheme', 'Toggle Light/Dark Theme', 'View', press('#btn-theme'), { buttonId: 'btn-theme' });
  for (const [id, label] of PANELS) {
    add(`view.panel.${id}`, `Toggle ${label}`, 'View', press(`.panel-toggle[data-toggle="${id}"]`));
  }
  // Breakpoints live in the Run & Debug side bar; there is no bottom tab for them.
  const showBreakpoints = () => { reveal('left'); if (sidebar) sidebar.select('debug'); };
  if (hasDebugger) add('view.tab.breakpoints', 'Show Breakpoints', 'View', showBreakpoints);
  for (const [id, label, panel] of TABS) {
    add(`view.tab.${id}`, `Show ${label} Tab`, 'View', () => { reveal(panel); click(`#tabbtn-${id}`); });
  }
  if (sidebar) {
    const views = hasDebugger ? [...SIDEBAR_VIEWS, ['debug', 'Run & Debug']] : SIDEBAR_VIEWS;
    for (const [id, label] of views) {
      add(`view.sidebar.${id}`, `Show ${label} Side Bar`, 'View', () => { reveal('left'); sidebar.select(id); });
    }
  }

  // Rewinding works without the debugger leaf too; circuit.rewind is the old id.
  add('debug.restart', 'Restart (Step 0)', 'Debug', () => { app.reset(); refresh(); }, {
    aliases: ['circuit.rewind'], buttonId: 'btn-reset', bind: true,
    keybinding: 'Ctrl+Home', when: () => typeof app.isAtStart !== 'function' || !app.isAtStart(),
  });
  if (hasDebugger) {
    add('debug.step', 'Step', 'Debug', () => { app.stepDebugger(); }, { keybinding: 'F10', when: () => !app.isAtEnd() });
    add('debug.stepPrevious', 'Step Back', 'Debug', () => { app.stepPrevious(); }, { keybinding: 'Shift+F10', when: () => !app.isAtStart() });
    add('debug.playPause', 'Play / Pause', 'Debug', () => { app.playPause(); }, { keybinding: 'F8' });
    add('debug.runToEnd', 'Run to End', 'Debug', () => { app.runToEnd(); }, { keybinding: 'Ctrl+End', when: () => !app.isAtEnd() });
    // F5 is "continue" whenever the app has focus (it shadows the browser reload; Ctrl+R still reloads).
    // At the end of the run it restarts from step 0 and runs again.
    add('debug.runToBreakpoint', 'Continue / Run to Breakpoint', 'Debug', () => {
      if (app.isAtEnd()) app.reset();
      app.runToBreakpoint();
    }, { keybinding: 'F5', scope: 'global' });
    add('debug.clearBreakpoints', 'Remove All Breakpoints', 'Debug', () => { app.clearAllBreakpoints(); app.notify(); });
    add('debug.disableAllBreakpoints', 'Disable All Breakpoints', 'Debug', () => { app.setAllBreakpointsEnabled(false); });
    add('debug.enableAllBreakpoints', 'Enable All Breakpoints', 'Debug', () => { app.setAllBreakpointsEnabled(true); });
    add('debug.addConditionalBreakpoint', 'Add Conditional Breakpoint…', 'Debug', () => { showBreakpoints(); breakpointsView()?.openBuilder(); });
  }

  add('file.copyJson', 'Copy Circuit JSON', 'File', press('#btn-copy'), { buttonId: 'btn-copy' });
  add('file.importJson', 'Import JSON', 'File', press('#btn-import'), { buttonId: 'btn-import' });
  add('file.downloadJson', 'Download JSON', 'File', press('#btn-export'), { buttonId: 'btn-export' });
  add('file.shareUrl', 'Generate Share URL', 'File', press('#btn-share'), { buttonId: 'btn-share' });
  add('file.copyShareUrl', 'Copy Share URL', 'File', press('#btn-copy-share-url'), { buttonId: 'btn-copy-share-url' });
  add('view.resetLayout', 'Reset Layout', 'View', () => { if (typeof deps.resetLayout === 'function') deps.resetLayout(); });
  registerEditCommands(registry, { ...deps, hasDebugger, promptName: deps.promptName ?? (() => null) });
  return registry;
}
