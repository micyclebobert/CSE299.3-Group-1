// =============================================================================
// src/ui/commands/registerEditCommands.js
// -----------------------------------------------------------------------------
// Selection, clipboard, row/column and gate-replacement commands. These are the
// actions behind the keyboard shortcuts and every context-menu item: each one
// acts on the controller's current selection ("select, then act").
// =============================================================================

import { Selection } from '../../editor/Selection.js';

const range = (from, to) => { const out = []; for (let i = from; i <= to; i++) out.push(i); return out; };

export function registerEditCommands(registry, deps) {
  const { app, refresh, promptName, doc, showPanel, openContextMenu } = deps;
  const add = (id, title, category, run, extra = {}) => registry.register({ id, title, category, run, ...extra });
  const gates = () => app.selectionHasGates?.() === true;
  const textSelected = () => String(doc?.getSelection?.()?.toString() ?? '') !== '';
  const rowSpan = () => app.selectionRowSpan?.() ?? null;
  const columnSpan = () => app.selectionColumnSpan?.() ?? null;
  const then = (fn) => () => { fn(); refresh(); };

  add('edit.copy', 'Copy', 'Edit', () => { app.copySelection(); }, { keybinding: 'Ctrl+C', when: () => gates() && !textSelected() });
  add('edit.cut', 'Cut', 'Edit', then(() => app.cutSelection()), { keybinding: 'Ctrl+X', when: () => gates() && !textSelected() });
  add('edit.paste', 'Paste', 'Edit', then(() => app.pasteClipboard()), { keybinding: 'Ctrl+V', when: () => app.hasClipboard?.() === true });
  add('edit.duplicate', 'Duplicate', 'Edit', then(() => app.duplicateSelection()), { keybinding: 'Ctrl+D', when: gates });
  add('edit.deleteSelection', 'Delete Selection', 'Edit', then(() => app.deleteSelection()), { when: gates });
  add('edit.selectAll', 'Select All', 'Edit', () => { app.selectAll(); }, { keybinding: 'Ctrl+A' });
  add('edit.group', 'Group Selection into Subcircuit…', 'Edit', () => {
    const name = promptName('Name for the new subcircuit', 'Group');
    if (name === null || name === undefined) return;
    app.groupSelection(name);
    refresh();
  }, { keybinding: 'Ctrl+G', when: gates });
  // Reveals the Details panel and moves focus into its card (gate editor, or the summary).
  add('edit.properties', 'Edit Properties', 'Edit', () => {
    if (typeof showPanel === 'function') showPanel('right');
    const details = deps.details ? deps.details() : null;
    if (!details) { app.setStatus('The Details panel is unavailable.'); return; }
    details.focus();
  });
  add('edit.contextMenu', 'Open Context Menu', 'Edit', () => { if (openContextMenu) openContextMenu(); }, { keybinding: 'ContextMenu', scope: 'strict' });

  const rows = (fn) => () => { const s = rowSpan(); if (s) { fn(s); refresh(); } };
  add('row.insertAbove', 'Insert Row Above', 'Circuit', rows((s) => app.insertQubitRowAt(s.row0)), { when: () => rowSpan() !== null });
  add('row.insertBelow', 'Insert Row Below', 'Circuit', rows((s) => app.insertQubitRowAt(s.row1 + 1)), { when: () => rowSpan() !== null });
  add('row.delete', 'Delete Row', 'Circuit', rows((s) => {
    for (const r of range(s.row0, s.row1).reverse()) if (app.removeQubitRowAt(r).conflict) break;
  }), { when: () => rowSpan() !== null });
  add('row.select', 'Select Row', 'Edit', () => { const s = rowSpan(); if (s) app.setSelection(Selection.ofRows(s.row0, s.row1)); }, { when: () => rowSpan() !== null });

  const columns = (fn) => () => { const s = columnSpan(); if (s) { fn(s); refresh(); } };
  add('column.insertBefore', 'Insert Column Before', 'Circuit', columns((s) => app.insertColumnAtIndex(s.column0)), { when: () => columnSpan() !== null });
  add('column.insertAfter', 'Insert Column After', 'Circuit', columns((s) => app.insertColumnAtIndex(s.column1 + 1)), { when: () => columnSpan() !== null });
  add('column.delete', 'Delete Column', 'Circuit', columns((s) => {
    for (const c of range(s.column0, s.column1).reverse()) if (app.removeColumn(c).conflict) break;
    app.clearSelection();
  }), { when: () => columnSpan() !== null });
  add('column.toggleBreakpoint', 'Toggle Breakpoint on Column', 'Debugger', columns((s) => {
    for (const c of range(s.column0, s.column1)) app.toggleColumnBreakpoint(c);
    app.notify();
  }), { when: () => columnSpan() !== null });
  add('column.seekAfter', 'Debug: Seek After Column', 'Debugger', () => {
    const s = columnSpan();
    if (s) { app.seekAfterColumn(s.column1); refresh(); }
  }, { when: () => columnSpan() !== null });
  add('column.select', 'Select Column', 'Edit', () => { const s = columnSpan(); if (s) app.setSelection(Selection.ofColumns(s.column0, s.column1)); }, { when: () => columnSpan() !== null });

  // One command per catalog gate; only the same-arity gates of the selected gate are enabled.
  const candidates = () => {
    const cell = app.getSelectedCell?.();
    return cell ? app.replacementCandidates(cell.column, cell.row).map((e) => e.name) : [];
  };
  for (const entry of app.catalog ?? []) {
    if (entry.subcircuit) continue;
    add(`edit.replaceWith.${entry.name}`, `Replace Gate With ${entry.label ?? entry.name}`, 'Edit', () => {
      const cell = app.getSelectedCell();
      if (cell) { app.replaceGateWith(cell.column, cell.row, entry.name); refresh(); }
    }, { menuLabel: entry.label ?? entry.name, when: () => candidates().includes(entry.name) });
  }
  return registry;
}
