import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { registerEditCommands } from '../../../src/ui/commands/registerEditCommands.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { createKeyDispatcher } from '../../../src/ui/commands/keybindings.js';
import { Selection } from '../../../src/editor/Selection.js';

function setup(over = {}) {
  const log = [];
  const rec = (name, result = { conflict: false }) => (...a) => { log.push([name, ...a]); return result; };
  const app = {
    catalog: [{ name: 'H', label: 'H' }, { name: 'X', label: 'X' }],
    hasGates: true, clipboard: true, rows: { row0: 1, row1: 2 }, cols: { column0: 3, column1: 4 }, cell: null,
    selectionHasGates() { return this.hasGates; }, hasClipboard() { return this.clipboard; },
    selectionRowSpan() { return this.rows; }, selectionColumnSpan() { return this.cols; },
    getSelectedCell() { return this.cell; }, replacementCandidates: () => [{ name: 'X' }],
    copySelection: rec('copy'), cutSelection: rec('cut'), pasteClipboard: rec('paste'), duplicateSelection: rec('dup'),
    deleteSelection: rec('del'), selectAll: rec('all'), groupSelection: rec('group'), setStatus: rec('status'),
    insertQubitRowAt: rec('insRow'), removeQubitRowAt: rec('rmRow'), insertColumnAtIndex: rec('insCol'), removeColumn: rec('rmCol'),
    toggleColumnBreakpoint: rec('bp'), notify: rec('notify'), clearSelection: rec('clear'), setSelection: rec('setSel'), replaceGateWith: rec('replace'),
    ...over,
  };
  const reg = new CommandRegistry();
  const doc = { getSelection: () => ({ toString: () => '' }), getElementById: () => null };
  registerEditCommands(reg, { app, refresh: rec('refresh'), promptName: over.promptName ?? (() => 'Named'), doc, showPanel: rec('panel'), openContextMenu: rec('menu'), details: over.details });
  return { reg, app, log, dispatch: createKeyDispatcher(reg) };
}
const key = (k, mods = {}) => ({ key: k, target: { tagName: 'DIV' }, preventDefault() {}, ...mods });

test('clipboard shortcuts dispatch to the selection actions', () => {
  const { dispatch, log } = setup();
  strictEqual(dispatch(key('c', { ctrlKey: true })), true);
  dispatch(key('x', { ctrlKey: true }));
  dispatch(key('v', { ctrlKey: true }));
  dispatch(key('d', { ctrlKey: true }));
  dispatch(key('a', { ctrlKey: true }));
  deepStrictEqual(log.map((l) => l[0]), ['copy', 'cut', 'refresh', 'paste', 'refresh', 'dup', 'refresh', 'all']);
});

test('shortcuts are inert without gates, a clipboard, or while text is selected', () => {
  const none = setup({ hasGates: false, clipboard: false });
  for (const k of ['c', 'x', 'v', 'd', 'g']) strictEqual(none.dispatch(key(k, { ctrlKey: true })), false, k);
  const editing = setup();
  strictEqual(editing.dispatch(key('c', { ctrlKey: true, target: { tagName: 'TEXTAREA' } })), false);
});

test('group prompts for a name and does nothing when cancelled', () => {
  const named = setup();
  named.reg.run('edit.group');
  deepStrictEqual(named.log[0], ['group', 'Named']);
  const cancelled = setup({ promptName: () => null });
  cancelled.reg.run('edit.group');
  strictEqual(cancelled.log.length, 0);
});

test('row commands use the selected row span', () => {
  const { reg, log } = setup();
  reg.run('row.insertAbove');
  reg.run('row.insertBelow');
  reg.run('row.delete');
  deepStrictEqual(log.filter((l) => l[0] !== 'refresh'), [['insRow', 1], ['insRow', 3], ['rmRow', 2], ['rmRow', 1]]);
});

test('column commands use the selected column span', () => {
  const { reg, log } = setup();
  reg.run('column.insertBefore');
  reg.run('column.insertAfter');
  reg.run('column.delete');
  reg.run('column.toggleBreakpoint');
  deepStrictEqual(log.filter((l) => !['refresh', 'notify', 'clear'].includes(l[0])), [
    ['insCol', 3], ['insCol', 5], ['rmCol', 4], ['rmCol', 3], ['bp', 3], ['bp', 4],
  ]);
});

test('row/column commands are disabled without a span; select commands reselect the span', () => {
  const { reg, app, log } = setup({ rows: null, cols: null });
  strictEqual(reg.isEnabled('row.delete'), false);
  strictEqual(reg.isEnabled('column.delete'), false);
  app.rows = { row0: 0, row1: 1 };
  reg.run('row.select');
  ok(log[0][1] instanceof Selection);
  deepStrictEqual(log[0][1].rows, [0, 1]);
});

test('replace-with commands exist per non-subcircuit gate and follow the candidates', () => {
  const { reg, log, app } = setup();
  strictEqual(reg.isEnabled('edit.replaceWith.X'), false, 'needs a selected gate');
  app.cell = { column: 2, row: 1 };
  strictEqual(reg.isEnabled('edit.replaceWith.X'), true);
  strictEqual(reg.isEnabled('edit.replaceWith.H'), false);
  reg.run('edit.replaceWith.X');
  deepStrictEqual(log[0], ['replace', 2, 1, 'X']);
});

test('edit.properties reveals the Details panel and focuses it', () => {
  const noPanel = setup();
  noPanel.reg.run('edit.properties');
  deepStrictEqual(noPanel.log.map((l) => l[0]), ['panel', 'status'], 'no Details panel in this DOM');
  const calls = [];
  const { reg, log } = setup({ details: () => ({ focus: () => calls.push('focus') }) });
  strictEqual(reg.isEnabled('edit.properties'), true);
  reg.run('edit.properties');
  deepStrictEqual(log, [['panel', 'right']]);
  deepStrictEqual(calls, ['focus']);
});

test('the context-menu key opens the menu', () => {
  const { reg, log } = setup();
  reg.run('edit.contextMenu');
  strictEqual(log[0][0], 'menu');
});
