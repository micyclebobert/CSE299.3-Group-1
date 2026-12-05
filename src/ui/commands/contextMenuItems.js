// =============================================================================
// src/ui/commands/contextMenuItems.js
// -----------------------------------------------------------------------------
// Pure menu definitions for the shared ContextMenu: which command ids appear
// for a gate, a row label, a ruler column or empty canvas. Pure; no DOM.
// =============================================================================

const cmd = (id) => ({ command: id });
const SEP = { separator: true };
// Analyses offered on gates, rows and columns (only the applicable ones are enabled).
const analyze = () => [SEP, { command: 'analyze.explain', label: 'Explain' }, { command: 'analyze.influence', label: 'Influence from here' }, { command: 'analyze.findStep', label: 'Find step where…' }];

// "Replace with" lists only the replacement commands enabled for the current selection.
function replaceItems(registry, ctx) {
  return registry.list()
    .filter((c) => c.id.startsWith('edit.replaceWith.') && registry.isEnabled(c.id, ctx))
    .map((c) => cmd(c.id));
}

// Breakpoint / seek entries exist only when the debugger leaf registered their commands.
function debugItems(registry) {
  const ids = ['column.toggleBreakpoint', 'debug.addConditionalBreakpoint', 'column.seekAfter'].filter((id) => registry.has(id));
  return ids.length ? ids.map(cmd) : [];
}

// Expand / Collapse appears only when the selection is a sub-circuit box.
const toggleItems = (registry, ctx) => (registry.has('edit.toggleExpand') && registry.isEnabled('edit.toggleExpand', ctx) ? [cmd('edit.toggleExpand')] : []);

export function contextMenuItems(kind, registry, ctx = {}) {
  if (kind === 'gate') {
    const replace = replaceItems(registry, ctx);
    return [
      cmd('edit.duplicate'), cmd('edit.copy'), cmd('edit.cut'), cmd('edit.deleteSelection'), SEP,
      ...(replace.length ? [{ label: 'Replace with…', submenu: replace }] : []),
      ...toggleItems(registry, ctx), cmd('edit.properties'), cmd('edit.group'),
      ...analyze(),
    ];
  }
  if (kind === 'row') return [cmd('row.insertAbove'), cmd('row.insertBelow'), cmd('row.delete'), SEP, cmd('row.select'), ...analyze()];
  if (kind === 'column') {
    return [cmd('column.insertBefore'), cmd('column.insertAfter'), cmd('column.delete'), SEP, ...debugItems(registry), cmd('column.select'), ...analyze()];
  }
  return [cmd('edit.paste'), cmd('circuit.addColumn'), SEP, cmd('edit.selectAll')];
}

// Which menu the keyboard context-menu key should open for the current selection.
export function menuKindForSelection(selection, hasSingleGate) {
  if (hasSingleGate) return 'gate';
  if (selection.rows.length > 0 && selection.cells.length === 0 && selection.columns.length === 0) return 'row';
  if (selection.columns.length > 0 && selection.cells.length === 0 && selection.rows.length === 0) return 'column';
  return selection.isEmpty() || selection.cells.length === 0 ? 'canvas' : 'gate';
}
