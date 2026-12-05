// =============================================================================
// src/ui/commands/registerEditCommands.js
// -----------------------------------------------------------------------------
// Selection, clipboard, row/column and gate-replacement commands. These are the
// actions behind the keyboard shortcuts and every context-menu item: each one
// acts on the controller's current selection ("select, then act").
// =============================================================================

import { Selection } from '../../editor/Selection.js';
import { systemClipboard } from './systemClipboard.js';

const range = (from, to) => { const out = []; for (let i = from; i <= to; i++) out.push(i); return out; };

export function registerEditCommands(registry, deps) {
  const { app, refresh, promptName, doc, showPanel, openContextMenu } = deps;
  const add = (id, title, category, run, extra = {}) => registry.register({ id, title, category, run, ...extra });
  const gates = () => app.selectionHasGates?.() === true;
  const textSelected = () => String(doc?.getSelection?.()?.toString() ?? '') !== '';
  const rowSpan = () => app.selectionRowSpan?.() ?? null;
  const columnSpan = () => app.selectionColumnSpan?.() ?? null;
  const then = (fn) => () => { fn(); refresh(); };

  // The in-app clipboard is mirrored to the system clipboard as canonical JSON (best effort), and a
  // canonical JSON circuit/fragment found there is pasted too. Our own text is never re-read as external.
  const system = deps.systemClipboard ?? systemClipboard();
  let lastWritten = null; // text we last put on the system clipboard, null when that write failed
  let ignored = null; // stale system text left behind when a write failed: never adopted over the newer in-app copy
  const mirror = async () => {
    const json = app.clipboardJson?.() ?? null;
    if (json === null) return;
    const ok = await system.write(json);
    lastWritten = ok ? json : null;
    ignored = ok ? null : await system.read();
  };
  const adoptSystemClipboard = async () => {
    if (typeof app.setClipboardFromJson !== 'function') return;
    const text = await system.read();
    if (text !== null && text !== lastWritten && text !== ignored) app.setClipboardFromJson(text);
  };
  add('edit.copy', 'Copy', 'Edit', () => { if (!app.copySelection()?.conflict) mirror(); }, { keybinding: 'Ctrl+C', when: () => gates() && !textSelected() });
  add('edit.cut', 'Cut', 'Edit', () => { const r = app.cutSelection(); if (!r?.conflict) mirror(); refresh(); }, { keybinding: 'Ctrl+X', when: () => gates() && !textSelected() });
  add('edit.paste', 'Paste', 'Edit', async () => {
    await adoptSystemClipboard();
    app.pasteClipboard();
    refresh();
  }, { keybinding: 'Ctrl+V', when: () => !textSelected() });
  add('edit.duplicate', 'Duplicate', 'Edit', then(() => app.duplicateSelection()), { keybinding: 'Ctrl+D', when: gates });
  add('edit.deleteSelection', 'Delete Selection', 'Edit', then(() => app.deleteSelection()), { when: gates });
  add('edit.selectAll', 'Select All', 'Edit', () => { app.selectAll(); }, { keybinding: 'Ctrl+A' });
  add('edit.group', 'Group Selection into Subcircuit…', 'Edit', async () => {
    const name = await promptName('Name for the new subcircuit', 'Group');
    if (name === null || name === undefined) return;
    const problem = deps.groupNameProblem ? deps.groupNameProblem(name) : '';
    if (problem) { app.setStatus(`Cannot group: ${problem}`); return; }
    const result = app.groupSelection(name);
    if (!(result && result.conflict) && deps.publishGroup) deps.publishGroup(name);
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

  // Structural edits may need a decision (a dialog): refresh once the result has settled.
  const settle = (result) => Promise.resolve(result).then(refresh);
  const rows = (fn) => () => { const s = rowSpan(); if (s) settle(fn(s)); };
  add('row.insertAbove', 'Insert Row Above', 'Circuit', rows((s) => app.insertRowAt(s.row0)), { when: () => rowSpan() !== null });
  add('row.insertBelow', 'Insert Row Below', 'Circuit', rows((s) => app.insertRowAt(s.row1 + 1)), { when: () => rowSpan() !== null });
  add('row.delete', 'Delete Row', 'Circuit', rows((s) => app.deleteRows(s.row0, s.row1)), { when: () => rowSpan() !== null });
  add('row.select', 'Select Row', 'Edit', () => { const s = rowSpan(); if (s) app.setSelection(Selection.ofRows(s.row0, s.row1)); }, { when: () => rowSpan() !== null });

  const columns = (fn) => () => { const s = columnSpan(); if (s) { fn(s); refresh(); } };
  const structural = (fn) => () => { const s = columnSpan(); if (s) settle(fn(s)); };
  add('column.insertBefore', 'Insert Column Before', 'Circuit', structural((s) => app.insertColumnAt(s.column0)), { when: () => columnSpan() !== null });
  add('column.insertAfter', 'Insert Column After', 'Circuit', structural((s) => app.insertColumnAt(s.column1 + 1)), { when: () => columnSpan() !== null });
  add('column.delete', 'Delete Column', 'Circuit', structural((s) => app.deleteColumns(s.column0, s.column1)), { when: () => columnSpan() !== null });
  add('edit.toggleExpand', 'Expand / Collapse Sub-circuit', 'Edit', () => {
    const box = app.selectedBox?.();
    if (box) settle(app.toggleBoxExpanded(box.column, box.row));
  }, { when: () => (app.selectedBox?.() ?? null) !== null });
  if (deps.hasDebugger !== false) {
    add('column.toggleBreakpoint', 'Toggle Breakpoint on Column', 'Debug', columns((s) => {
      for (const c of range(s.column0, s.column1)) app.toggleColumnBreakpoint(c);
      app.notify();
    }), { when: () => columnSpan() !== null });
    add('column.seekAfter', 'Seek After Column', 'Debug', () => {
      const s = columnSpan();
      if (s) { app.seekAfterColumn(s.column1); refresh(); }
    }, { when: () => columnSpan() !== null });
  }
  add('column.select', 'Select Column', 'Edit', () => { const s = columnSpan(); if (s) app.setSelection(Selection.ofColumns(s.column0, s.column1)); }, { when: () => columnSpan() !== null });

  // One command per catalog gate; only the same-arity gates of the selected gate are enabled.
  const candidates = () => {
    const cell = app.getSelectedCell?.();
    return cell ? app.replacementCandidates(cell.column, cell.row).map((e) => e.name) : [];
  };
  add('edit.replaceGate', 'Replace Gate With…', 'Edit', () => { deps.palette?.open('Replace Gate With '); }, { when: () => candidates().length > 0 });
  for (const entry of app.catalog ?? []) {
    if (entry.subcircuit) continue;
    add(`edit.replaceWith.${entry.name}`, `Replace Gate With ${entry.label ?? entry.name}`, 'Edit', () => {
      const cell = app.getSelectedCell();
      if (cell) { app.replaceGateWith(cell.column, cell.row, entry.name); refresh(); }
    }, { menuLabel: entry.label ?? entry.name, when: () => candidates().includes(entry.name) });
  }
  return registry;
}
