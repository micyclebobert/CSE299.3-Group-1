import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { registerEditCommands } from '../../../src/ui/commands/registerEditCommands.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { createKeyDispatcher } from '../../../src/ui/commands/_keybindings.js';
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
    insertRowAt: rec('insRow'), deleteRows: rec('delRows'), insertColumnAt: rec('insCol'), deleteColumns: rec('delCols'),
    selectedBox() { return this.box ?? null; }, toggleBoxExpanded: rec('toggle'),
    toggleColumnBreakpoint: rec('bp'), notify: rec('notify'), clearSelection: rec('clear'), setSelection: rec('setSel'), replaceGateWith: rec('replace'),
    ...over,
  };
  const reg = new CommandRegistry();
  const doc = { getSelection: () => ({ toString: () => '' }), getElementById: () => null };
  registerEditCommands(reg, { app, refresh: rec('refresh'), promptName: over.promptName ?? (() => 'Named'), doc, showPanel: rec('panel'), openContextMenu: rec('menu'), details: over.details, groupNameProblem: over.groupNameProblem, publishGroup: over.publishGroup });
  return { reg, app, log, dispatch: createKeyDispatcher(reg) };
}
const key = (k, mods = {}) => ({ key: k, target: { tagName: 'DIV' }, preventDefault() {}, ...mods });

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('clipboard shortcuts dispatch to the selection actions', async () => {
  const { dispatch, log } = setup();
  strictEqual(dispatch(key('c', { ctrlKey: true })), true);
  dispatch(key('x', { ctrlKey: true }));
  dispatch(key('v', { ctrlKey: true }));
  await flush();
  dispatch(key('d', { ctrlKey: true }));
  dispatch(key('a', { ctrlKey: true }));
  deepStrictEqual(log.map((l) => l[0]), ['copy', 'cut', 'refresh', 'paste', 'refresh', 'dup', 'refresh', 'all']);
});

test('shortcuts are inert without gates, a clipboard, or while text is selected', () => {
  const none = setup({ hasGates: false, clipboard: false });
  for (const k of ['c', 'x', 'd', 'g']) strictEqual(none.dispatch(key(k, { ctrlKey: true })), false, k);
  const editing = setup();
  strictEqual(editing.dispatch(key('c', { ctrlKey: true, target: { tagName: 'TEXTAREA' } })), false);
});

test('group prompts for a name (sync or async dialog) and does nothing when cancelled', async () => {
  const named = setup();
  named.reg.run('edit.group');
  await flush();
  deepStrictEqual(named.log[0], ['group', 'Named']);
  const asyncNamed = setup({ promptName: async () => 'Later' });
  asyncNamed.reg.run('edit.group');
  await flush();
  deepStrictEqual(asyncNamed.log[0], ['group', 'Later']);
  const cancelled = setup({ promptName: () => null });
  cancelled.reg.run('edit.group');
  await flush();
  strictEqual(cancelled.log.length, 0);
});

test('group publishes the new subcircuit to the Library, and refuses a taken name before grouping', async () => {
  const published = [];
  const ok1 = setup({ publishGroup: (n) => published.push(n) });
  ok1.reg.run('edit.group');
  await flush();
  deepStrictEqual(published, ['Named']);
  const taken = setup({ groupNameProblem: () => 'already in the Library.', publishGroup: (n) => published.push(n) });
  taken.reg.run('edit.group');
  await flush();
  deepStrictEqual(taken.log.map((l) => l[0]), ['status']);
  deepStrictEqual(published, ['Named']);
  const refused = setup({ groupSelection: () => ({ conflict: true }), publishGroup: (n) => published.push(n) });
  refused.reg.run('edit.group');
  await flush();
  deepStrictEqual(published, ['Named']);
});

test('paste is available without an in-app clipboard (the system clipboard may hold a circuit)', async () => {
  const { reg } = setup({ clipboard: false });
  strictEqual(reg.isEnabled('edit.paste'), true);
});

test('copy mirrors canonical JSON to the system clipboard; paste adopts foreign JSON but not our own', async () => {
  const written = [];
  let incoming = null;
  const system = { write: async (t) => { written.push(t); return true; }, read: async () => incoming };
  const log = [];
  const app = {
    catalog: [], selectionHasGates: () => true, copySelection: () => ({ conflict: false }), clipboardJson: () => '{"clip":1}',
    setClipboardFromJson: (t) => log.push(['adopt', t]), pasteClipboard: () => log.push(['paste']), setStatus() {},
  };
  const reg = new CommandRegistry();
  registerEditCommands(reg, { app, refresh() {}, promptName: () => null, doc: { getSelection: () => ({ toString: () => '' }) }, systemClipboard: system });
  reg.run('edit.copy');
  await flush();
  deepStrictEqual(written, ['{"clip":1}']);
  incoming = '{"clip":1}'; // our own text: not re-adopted
  reg.run('edit.paste');
  await flush();
  deepStrictEqual(log, [['paste']]);
  incoming = '{"other":2}';
  reg.run('edit.paste');
  await flush();
  deepStrictEqual(log.slice(1), [['adopt', '{"other":2}'], ['paste']]);
});

test('a failed system write keeps the newer in-app copy over the stale system text', async () => {
  const log = [];
  const system = { write: async () => false, read: async () => '{"stale":1}' };
  const app = {
    catalog: [], selectionHasGates: () => true, copySelection: () => ({ conflict: false }), clipboardJson: () => '{"clip":2}',
    setClipboardFromJson: (t) => log.push(['adopt', t]), pasteClipboard: () => log.push(['paste']), setStatus() {},
  };
  const reg = new CommandRegistry();
  registerEditCommands(reg, { app, refresh() {}, promptName: () => null, doc: { getSelection: () => ({ toString: () => '' }) }, systemClipboard: system });
  reg.run('edit.copy');
  await flush();
  reg.run('edit.paste');
  await flush();
  deepStrictEqual(log, [['paste']]);
});

test('Replace Gate With… opens the palette filtered to the replacement commands', () => {
  const log = [];
  const { reg } = setup({ cell: { column: 0, row: 0 } });
  const r2 = new CommandRegistry();
  registerEditCommands(r2, { app: { catalog: [{ name: 'X', label: 'X' }], getSelectedCell: () => ({ column: 0, row: 0 }), replacementCandidates: () => [{ name: 'X' }] }, refresh() {}, promptName: () => null, doc: {}, palette: { open: (q) => log.push(q) } });
  r2.run('edit.replaceGate');
  deepStrictEqual(log, ['Replace Gate With ']);
  strictEqual(reg.isEnabled('edit.replaceGate'), true);
});

test('row commands call the planner-backed methods once for the whole span, then refresh when settled', async () => {
  const { reg, log } = setup();
  reg.run('row.insertAbove');
  reg.run('row.insertBelow');
  reg.run('row.delete');
  deepStrictEqual(log.map((l) => l[0]), ['insRow', 'insRow', 'delRows'], 'refresh waits for the result');
  await flush();
  deepStrictEqual(log.filter((l) => l[0] !== 'refresh'), [['insRow', 1], ['insRow', 3], ['delRows', 1, 2]]);
  strictEqual(log.filter((l) => l[0] === 'refresh').length, 3);
});

test('column commands call the planner-backed methods once for the whole span', async () => {
  const { reg, log } = setup();
  reg.run('column.insertBefore');
  reg.run('column.insertAfter');
  reg.run('column.delete');
  reg.run('column.toggleBreakpoint');
  await flush();
  deepStrictEqual(log.filter((l) => !['refresh', 'notify', 'clear'].includes(l[0])), [
    ['insCol', 3], ['insCol', 5], ['delCols', 3, 4], ['bp', 3], ['bp', 4],
  ]);
  strictEqual(log.filter((l) => l[0] === 'refresh').length, 4);
});

test('a pending decision delays the refresh until the result settles', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { reg, log } = setup({ deleteColumns: (...a) => { log.push(['delCols', ...a]); return gate; } });
  reg.run('column.delete');
  await flush();
  strictEqual(log.some((l) => l[0] === 'refresh'), false);
  release({ conflict: true });
  await flush();
  strictEqual(log.some((l) => l[0] === 'refresh'), true);
});

test('edit.toggleExpand works on the selected box (including a span cell) and is disabled otherwise', async () => {
  const { reg, app, log } = setup();
  strictEqual(reg.isEnabled('edit.toggleExpand'), false);
  app.box = { column: 2, row: 1 };
  strictEqual(reg.isEnabled('edit.toggleExpand'), true);
  strictEqual(reg.get ? reg.get('edit.toggleExpand').title : 'Expand / Collapse Sub-circuit', 'Expand / Collapse Sub-circuit');
  reg.run('edit.toggleExpand');
  await flush();
  deepStrictEqual(log.filter((l) => l[0] === 'toggle'), [['toggle', 2, 1]]);
  strictEqual(log.at(-1)[0], 'refresh');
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
