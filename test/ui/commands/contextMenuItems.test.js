import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { contextMenuItems, menuKindForSelection } from '../../../src/ui/commands/contextMenuItems.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { registerEditCommands } from '../../../src/ui/commands/registerEditCommands.js';
import { Selection } from '../../../src/editor/Selection.js';

const ids = (items) => items.filter((i) => i.command).map((i) => i.command);

const ANALYZE = ['analyze.explain', 'analyze.influence', 'analyze.findStep'];

function registry(candidates = ['X', 'Z'], box = null) {
  const reg = new CommandRegistry();
  const app = {
    catalog: [{ name: 'H', label: 'H' }, { name: 'X', label: 'X' }, { name: 'Z', label: 'Z' }, { name: 'Box', label: 'Box', subcircuit: true }],
    getSelectedCell: () => ({ column: 0, row: 0 }), selectedBox: () => box, replacementCandidates: () => candidates.map((name) => ({ name })),
  };
  registerEditCommands(reg, { app, refresh() {}, promptName: () => null });
  reg.register({ id: 'circuit.addColumn', title: 'Add Column', run() {} });
  for (const id of [...ANALYZE, 'debug.addConditionalBreakpoint']) reg.register({ id, title: id, run() {} });
  return reg;
}

test('every id used by a menu is a registered command', () => {
  const reg = registry();
  for (const kind of ['gate', 'row', 'column', 'canvas']) {
    for (const id of ids(contextMenuItems(kind, reg))) ok(reg.has(id), `${kind}: ${id}`);
  }
});

test('gate menu offers delete, duplicate, copy, replace submenu and properties', () => {
  const items = contextMenuItems('gate', registry());
  const list = ids(items);
  for (const id of ['edit.deleteSelection', 'edit.duplicate', 'edit.copy', 'edit.properties']) ok(list.includes(id), id);
  const replace = items.find((i) => i.submenu);
  deepStrictEqual(ids(replace.submenu), ['edit.replaceWith.X', 'edit.replaceWith.Z']);
});

test('gate, row and column menus offer Explain, Influence and Find step', () => {
  const reg = registry();
  for (const kind of ['gate', 'row', 'column']) {
    const items = contextMenuItems(kind, reg);
    deepStrictEqual(items.filter((i) => i.command && i.command.startsWith('analyze.')).map((i) => i.label), ['Explain', 'Influence from here', 'Find step where…']);
  }
  strictEqual(ids(contextMenuItems('canvas', reg)).some((id) => id.startsWith('analyze.')), false);
});

test('Expand / Collapse appears in the gate menu only while the selection is a box', () => {
  ok(ids(contextMenuItems('gate', registry(['X'], { column: 0, row: 0 }))).includes('edit.toggleExpand'));
  strictEqual(ids(contextMenuItems('gate', registry(['X'], null))).includes('edit.toggleExpand'), false);
});

test('replace submenu is omitted when nothing can replace the gate', () => {
  strictEqual(contextMenuItems('gate', registry([])).some((i) => i.submenu), false);
});

test('row, column and canvas menus match the spec', () => {
  const reg = registry();
  deepStrictEqual(ids(contextMenuItems('row', reg)), ['row.insertAbove', 'row.insertBelow', 'row.delete', 'row.select', ...ANALYZE]);
  deepStrictEqual(ids(contextMenuItems('column', reg)), ['column.insertBefore', 'column.insertAfter', 'column.delete', 'column.toggleBreakpoint', 'debug.addConditionalBreakpoint', 'column.seekAfter', 'column.select', ...ANALYZE]);
  deepStrictEqual(ids(contextMenuItems('canvas', reg)), ['edit.paste', 'circuit.addColumn', 'edit.selectAll']);
});

test('menuKindForSelection picks the menu for the keyboard context-menu key', () => {
  strictEqual(menuKindForSelection(Selection.ofCell(0, 0), true), 'gate');
  strictEqual(menuKindForSelection(Selection.ofRows(1), false), 'row');
  strictEqual(menuKindForSelection(Selection.ofColumns(1), false), 'column');
  strictEqual(menuKindForSelection(Selection.empty(), false), 'canvas');
  strictEqual(menuKindForSelection(Selection.ofRect(0, 0, 1, 1), false), 'gate');
});

test('column menu omits breakpoint and seek entries when their commands are not registered', async () => {
  const { contextMenuItems } = await import('../../../src/ui/commands/contextMenuItems.js');
  const none = { has: () => false, list: () => [] };
  const some = { has: () => true, list: () => [] };
  const ids = (reg) => contextMenuItems('column', reg).map((i) => i.command).filter(Boolean);
  strictEqual(ids(none).includes('column.toggleBreakpoint'), false);
  strictEqual(ids(none).includes('column.seekAfter'), false);
  strictEqual(ids(some).includes('column.toggleBreakpoint'), true);
});
