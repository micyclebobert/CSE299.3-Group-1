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
const SIDEBAR_VIEWS = [['gates', 'Gates'], ['library', 'Library'], ['debug', 'Run & Debug']];
const PANELS = [['left', 'Side Bar'], ['bottom', 'Bottom Panel'], ['right', 'Details']];

export function registerAppCommands(registry, deps) {
  const { app, refresh, click, canvasUi, placement, library, clearPaletteSelection, palette, doc, sidebar, showPanel, ribbonStore, breakpointsView = () => null } = deps;
  const reveal = (id) => { if (typeof showPanel === 'function') showPanel(id); };
  const add = (id, title, category, run, extra = {}) => registry.register({ id, title, category, run, ...extra });
  const press = (selector) => () => { click(selector); };
  const zoom = (delta) => () => { if (canvasUi.zoomAt) canvasUi.zoomAt(delta); };
  const move = (dx, dy) => () => { placement.moveCursor(dx, dy); };

  add('palette.open', 'Show All Commands', 'View', () => { palette.open(); }, { keybinding: ['Ctrl+Shift+P', 'F1'], scope: 'global' });

  add('circuit.simulate', 'Simulate', 'Circuit', () => { app.simulate(); refresh(); }, { buttonId: 'btn-simulate', bind: true, keybinding: 'Ctrl+Enter' });
  add('circuit.rewind', 'Rewind Debugger to Step 0', 'Circuit', () => { app.reset(); refresh(); }, { buttonId: 'btn-reset', bind: true });
  add('circuit.addRow', 'Add Qubit Row', 'Circuit', () => { const r = app.addQubitRow(); if (!r.conflict) refresh(); }, { buttonId: 'btn-add-row', bind: true });
  add('circuit.removeRow', 'Remove Last Qubit Row', 'Circuit', () => {
    const n = app.numQubits;
    if (n <= 1) { app.setStatus('Cannot remove the last qubit row.'); return; }
    const r = app.removeQubitRow(n - 1);
    if (!r.conflict) refresh();
  }, { buttonId: 'btn-remove-row', bind: true });
  add('circuit.addColumn', 'Add Column', 'Circuit', () => { app.addColumn(); refresh(); }, { buttonId: 'btn-add-col', bind: true });
  add('circuit.removeColumn', 'Remove Last Column', 'Circuit', () => {
    const cols = app.currentCircuit ? app.currentCircuit.columns.length : 0;
    if (cols <= 0) { app.setStatus('No columns to remove.'); return; }
    const r = app.removeColumn(cols - 1);
    if (!r.conflict) refresh();
  }, { buttonId: 'btn-remove-col', bind: true });
  add('circuit.clear', 'Clear Circuit', 'Circuit', () => { app.clearCircuit(); refresh(); }, { buttonId: 'btn-clear', bind: true });
  add('circuit.new', 'New Circuit', 'File', () => { library().newCircuit(); }, { buttonId: 'btn-new-circuit' });
  add('circuit.save', 'Save as Subcircuit', 'File', () => {
    const dialog = doc.getElementById('save-dialog');
    if (dialog && dialog.open) return; // the name prompt is already showing
    library().save();
  }, { buttonId: 'btn-save-circuit', keybinding: 'Ctrl+S', scope: 'global' });
  add('circuit.sample', 'Sample Shots', 'Circuit', () => { reveal('bottom'); click('#tabbtn-shots'); app.resample(); }, { buttonId: 'btn-sample' });

  add('edit.undo', 'Undo', 'Edit', () => { app.undo(); refresh(); }, { buttonId: 'btn-undo', bind: true, keybinding: 'Ctrl+Z', when: () => app.canUndo });
  add('edit.redo', 'Redo', 'Edit', () => { app.redo(); refresh(); }, { buttonId: 'btn-redo', bind: true, keybinding: ['Ctrl+Shift+Z', 'Ctrl+Y'], when: () => app.canRedo });
  add('edit.deleteGate', 'Delete Selected Gate', 'Edit', () => {
    // A rectangle / row / column selection deletes every gate in it; a single gate keeps the classic path.
    if (!app.getSelectedCell?.() && app.selectionHasGates?.()) { app.deleteSelection(); refresh(); } else placement.deleteSelected();
  }, { keybinding: ['Delete', 'Backspace'], scope: 'strict' });
  add('edit.placeArmedGate', 'Place Armed Gate', 'Edit', () => { placement.placeArmed(); }, { keybinding: ['Enter', 'Space'], scope: 'strict' });
  add('edit.cancel', 'Cancel / Disarm Gate', 'Edit', () => {
    placement.cancel();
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
    add(`view.panel.${id}`, `Toggle ${label} Panel`, 'View', press(`.panel-toggle[data-toggle="${id}"]`));
  }
  // Breakpoints live in the Run & Debug side bar; there is no bottom tab for them.
  const showBreakpoints = () => { reveal('left'); if (sidebar) sidebar.select('debug'); };
  add('view.tab.breakpoints', 'Show Breakpoints', 'View', showBreakpoints);
  for (const [id, label, panel] of TABS) {
    add(`view.tab.${id}`, `Show ${label} Tab`, 'View', () => { reveal(panel); click(`#tabbtn-${id}`); });
  }
  if (sidebar) {
    for (const [id, label] of SIDEBAR_VIEWS) {
      add(`view.sidebar.${id}`, `Show ${label} Side Bar`, 'View', () => { reveal('left'); sidebar.select(id); });
    }
  }

  add('debug.restart', 'Debugger: Restart (Step 0)', 'Debugger', () => { app.reset(); }, { keybinding: 'Ctrl+Home', when: () => !app.isAtStart() });
  add('debug.step', 'Debugger: Step', 'Debugger', () => { app.stepDebugger(); }, { keybinding: 'F10', when: () => !app.isAtEnd() });
  add('debug.stepPrevious', 'Debugger: Step Back', 'Debugger', () => { app.stepPrevious(); }, { keybinding: 'Shift+F10', when: () => !app.isAtStart() });
  add('debug.playPause', 'Debugger: Play / Pause', 'Debugger', () => { app.playPause(); }, { keybinding: 'F8' });
  add('debug.runToEnd', 'Debugger: Run to End', 'Debugger', () => { app.runToEnd(); }, { keybinding: 'Ctrl+End', when: () => !app.isAtEnd() });
  add('debug.runToBreakpoint', 'Debugger: Run to Breakpoint / Continue', 'Debugger', () => { app.runToBreakpoint(); }, { keybinding: 'F5', when: () => !app.isAtEnd() });
  add('debug.clearBreakpoints', 'Debugger: Remove All Breakpoints', 'Debugger', () => { app.clearAllBreakpoints(); app.notify(); });
  add('debug.disableAllBreakpoints', 'Debugger: Disable All Breakpoints', 'Debugger', () => { app.setAllBreakpointsEnabled(false); });
  add('debug.enableAllBreakpoints', 'Debugger: Enable All Breakpoints', 'Debugger', () => { app.setAllBreakpointsEnabled(true); });
  add('debug.addConditionalBreakpoint', 'Debugger: Add Conditional Breakpoint…', 'Debugger', () => { showBreakpoints(); breakpointsView()?.openBuilder(); });

  add('file.copyJson', 'Copy Circuit JSON', 'File', press('#btn-copy'), { buttonId: 'btn-copy' });
  add('file.importJson', 'Import JSON', 'File', press('#btn-import'), { buttonId: 'btn-import' });
  add('file.downloadJson', 'Download JSON', 'File', press('#btn-export'), { buttonId: 'btn-export' });
  add('file.shareUrl', 'Generate Share URL', 'File', press('#btn-share'), { buttonId: 'btn-share' });
  add('file.copyShareUrl', 'Copy Share URL', 'File', press('#btn-copy-share-url'), { buttonId: 'btn-copy-share-url' });
  add('file.saveLayout', 'Save Panel Layout', 'File', press('#btn-layout-save'), { buttonId: 'btn-layout-save' });
  add('file.loadLayout', 'Load Panel Layout', 'File', press('#btn-layout-load'), { buttonId: 'btn-layout-load' });
  registerEditCommands(registry, { ...deps, promptName: deps.promptName ?? (() => null) });
  return registry;
}
