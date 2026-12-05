import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { registerAppCommands } from '../../../src/ui/commands/registerAppCommands.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { createKeyDispatcher } from '../../../src/ui/commands/_keybindings.js';

function setup(over = {}) {
  const log = [];
  const rec = (name) => (...a) => { log.push([name, ...a]); return { conflict: false }; };
  const app = {
    numQubits: 2, canUndo: true, canRedo: true, currentCircuit: { columns: [1, 2, 3] },
    simulate: rec('simulate'), reset: rec('reset'), insertRowAt: rec('insRow'), deleteRows: rec('delRows'),
    insertColumnAt: rec('insCol'), deleteColumns: rec('delCols'), gridExtent: () => 3, setAllBoxesExpanded: rec('all'), hasSubcircuitBoxes: () => true, clearCircuit: rec('clear'), undo: rec('undo'), redo: rec('redo'),
    stepDebugger: rec('step'), stepPrevious: rec('prev'), playPause: rec('play'), resample: rec('resample'),
    isAtStart: () => false, isAtEnd: () => false, runToEnd: rec('end'), runToBreakpoint: rec('bp'),
    setStatus: rec('status'), ...over,
  };
  const reg = new CommandRegistry();
  const doc = { getElementById: () => null };
  registerAppCommands(reg, {
    app, doc, refresh: rec('refresh'),
    click: rec('click'),
    palette: { open: rec('palette') },
    placement: { moveCursor: rec('cursor'), deleteSelected: rec('delete'), placeArmed: rec('place'), cancel: rec('cancel') },
    canvasUi: { zoomAt: rec('zoom'), zoomReset: rec('zoomReset'), disarm: rec('disarm') },
    library: () => ({ newCircuit: rec('new'), save: rec('save') }),
    clearPaletteSelection: rec('clearSel'), sidebar: { select() {} },
  });
  return { reg, log, app, dispatch: createKeyDispatcher(reg) };
}
const key = (k, mods = {}) => ({ key: k, target: { tagName: 'DIV' }, preventDefault() {}, ...mods });

test('ids are unique and every command has title and category', () => {
  const { reg } = setup();
  ok(reg.list().length >= 40);
  for (const c of reg.list()) { ok(c.title && c.category, c.id); }
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('toolbar commands run app actions then refresh once settled', async () => {
  const { reg, log } = setup();
  reg.run('circuit.simulate');
  reg.run('circuit.addRow');
  reg.run('circuit.removeRow');
  reg.run('circuit.addColumn');
  reg.run('circuit.removeColumn');
  await flush();
  deepStrictEqual(log.filter((l) => l[0] !== 'refresh'), [['simulate'], ['insRow', 2], ['delRows', 1, 1], ['insCol', 3], ['delCols', 2, 2]]);
  strictEqual(log.filter((l) => l[0] === 'refresh').length, 5);
});

test('add / remove column work on the grid extent, which can exceed the stored columns', async () => {
  const { reg, log } = setup({ gridExtent: () => 7 });
  reg.run('circuit.addColumn');
  reg.run('circuit.removeColumn');
  await flush();
  deepStrictEqual(log.filter((l) => l[0] !== 'refresh'), [['insCol', 7], ['delCols', 6, 6]]);
});

test('expand all / collapse all go through the controller and need sub-circuits', async () => {
  const { reg, log, app } = setup();
  reg.run('circuit.expandAll');
  reg.run('circuit.collapseAll');
  await flush();
  deepStrictEqual(log.filter((l) => l[0] === 'all'), [['all', true], ['all', false]]);
  strictEqual(reg.get ? reg.get('circuit.expandAll').title : 'Expand All Sub-circuits', 'Expand All Sub-circuits');
  app.hasSubcircuitBoxes = () => false;
  strictEqual(reg.isEnabled('circuit.expandAll'), false);
  strictEqual(reg.isEnabled('circuit.collapseAll'), false);
});

test('removing the last row or an absent column only reports status', () => {
  const { reg, log } = setup({ numQubits: 1, gridExtent: () => 0 });
  reg.run('circuit.removeRow');
  reg.run('circuit.removeColumn');
  deepStrictEqual(log.map((l) => l[0]), ['status', 'status']);
});

test('existing shortcuts dispatch to the right actions', () => {
  const { dispatch, log } = setup();
  dispatch(key('z', { ctrlKey: true }));
  dispatch(key('z', { ctrlKey: true, shiftKey: true }));
  dispatch(key('y', { ctrlKey: true }));
  dispatch(key('ArrowRight'));
  dispatch(key('Delete'));
  dispatch(key(' '));
  dispatch(key('=')); dispatch(key('+', { shiftKey: true })); dispatch(key('-'));
  dispatch(key('0'));
  dispatch(key('Escape'));
  dispatch(key('s', { ctrlKey: true }));
  dispatch(key('p', { ctrlKey: true, shiftKey: true }));
  dispatch(key('F1'));
  dispatch(key('F10')); dispatch(key('F10', { shiftKey: true })); dispatch(key('F8'));
  dispatch(key('F5')); dispatch(key('Home', { ctrlKey: true })); dispatch(key('End', { ctrlKey: true }));
  const names = log.map((l) => l[0]).filter((n) => n !== 'refresh');
  deepStrictEqual(names, ['undo', 'redo', 'redo', 'cursor', 'delete', 'place', 'zoom', 'zoom', 'zoom', 'zoomReset', 'cancel', 'clearSel', 'disarm', 'save', 'palette', 'palette', 'step', 'prev', 'play', 'bp', 'reset', 'end']);
  deepStrictEqual(log.filter((l) => l[0] === 'cursor')[0], ['cursor', 1, 0]);
  deepStrictEqual(log.filter((l) => l[0] === 'zoom').map((l) => Math.sign(l[1])), [1, 1, -1]);
});

test('undo is disabled when history is empty and keys are ignored in text fields', () => {
  const { dispatch, log, reg } = setup({ canUndo: false });
  strictEqual(reg.isEnabled('edit.undo'), false);
  strictEqual(dispatch(key('z', { ctrlKey: true })), false);
  const input = { ...key('ArrowLeft'), target: { tagName: 'INPUT' } };
  strictEqual(dispatch(input), false);
  strictEqual(dispatch({ ...key('ArrowLeft'), target: { tagName: 'BUTTON' } }), false);
  strictEqual(log.length, 0);
});

test('panel/tab/theme commands click DOM controls', () => {
  const { reg, log } = setup();
  reg.run('view.panel.left');
  reg.run('view.tab.bloch');
  reg.run('view.toggleTheme');
  deepStrictEqual(log.map((l) => l[1]), ['.panel-toggle[data-toggle="left"]', '#tabbtn-bloch', '#btn-theme']);
});

test('tab commands reveal their panel; sidebar commands select a view', () => {
  const log = [];
  const reg = new CommandRegistry();
  const app = { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {} };
  registerAppCommands(reg, {
    app, doc: { getElementById: () => null }, refresh() {}, click: (s) => log.push(['click', s]),
    palette: { open() {} }, placement: {}, canvasUi: {}, library: () => ({}), clearPaletteSelection() {},
    showPanel: (id) => log.push(['show', id]),
    sidebar: { select: (id) => log.push(['select', id]) },
  });
  reg.run('view.tab.output');
  reg.run('view.tab.code');
  reg.run('view.sidebar.library');
  deepStrictEqual(log, [['show', 'bottom'], ['click', '#tabbtn-output'], ['show', 'bottom'], ['click', '#tabbtn-code'], ['show', 'left'], ['select', 'library']]);
  strictEqual(reg.has('view.tab.local-storage'), false);
});

test('view.cycleRibbon cycles the mode, persists it and refreshes', () => {
  const log = [];
  const reg = new CommandRegistry();
  registerAppCommands(reg, {
    app: { numQubits: 1, cycleRibbonMode: () => 'bloch' }, doc: { getElementById: () => null },
    refresh: () => log.push('refresh'), click() {}, palette: {}, placement: {}, canvasUi: {},
    ribbonStore: { save: (mode) => log.push(`save:${mode}`) },
  });
  reg.run('view.cycleRibbon');
  deepStrictEqual(log, ['save:bloch', 'refresh']);
});

test('debug commands are disabled at the matching end of the timeline', () => {
  const { reg } = setup({ isAtStart: () => true, isAtEnd: () => true });
  for (const id of ['debug.restart', 'debug.step', 'debug.stepPrevious', 'debug.runToEnd']) strictEqual(reg.isEnabled(id), false, id);
  strictEqual(reg.isEnabled('debug.playPause'), true);
  strictEqual(reg.isEnabled('debug.runToBreakpoint'), true, 'F5 stays available at the end: it restarts and runs');
});

test('breakpoint commands reveal the Run & Debug view; there is no bottom Breakpoints tab', () => {
  const log = [];
  const reg = new CommandRegistry();
  const app = {
    numQubits: 1, currentCircuit: { columns: [] }, setStatus() {}, notify() { log.push('notify'); },
    clearAllBreakpoints() { log.push('clear'); }, setAllBreakpointsEnabled: (on) => log.push(['all', on]),
  };
  registerAppCommands(reg, {
    app, doc: { getElementById: () => null }, refresh() {}, click: (s) => log.push(['click', s]),
    palette: { open() {} }, placement: {}, canvasUi: {}, library: () => ({}), clearPaletteSelection() {},
    showPanel: (id) => log.push(['show', id]),
    sidebar: { select: (id) => log.push(['select', id]) },
    breakpointsView: () => ({ openBuilder: () => log.push('builder') }),
  });
  reg.run('view.tab.breakpoints');
  reg.run('debug.addConditionalBreakpoint');
  reg.run('debug.disableAllBreakpoints');
  reg.run('debug.enableAllBreakpoints');
  reg.run('debug.clearBreakpoints');
  deepStrictEqual(log, [['show', 'left'], ['select', 'debug'], ['show', 'left'], ['select', 'debug'], 'builder', ['all', false], ['all', true], 'clear', 'notify']);
  strictEqual(reg.has('view.tab.debugger'), false);
});

test('the Shots tab has a show command and Sample Shots reveals it', () => {
  const log = [];
  const reg = new CommandRegistry();
  const app = { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {}, resample: () => log.push(['resample']) };
  registerAppCommands(reg, {
    app, doc: { getElementById: () => null }, refresh() {}, click: (s) => log.push(['click', s]),
    palette: { open() {} }, placement: {}, canvasUi: {}, library: () => ({}), clearPaletteSelection() {},
    showPanel: (id) => log.push(['show', id]),
  });
  ok(reg.has('view.tab.shots'));
  reg.run('circuit.sample');
  deepStrictEqual(log, [['show', 'bottom'], ['click', '#tabbtn-shots'], ['resample']]);
});

test('without the debugger leaf no debug command, tab, side bar view or breakpoint action registers', () => {
  const { reg } = setup({ hasDebugger: () => false });
  const ids = reg.list().map((c) => c.id);
  deepStrictEqual(ids.filter((id) => id.startsWith('debug.')), ['debug.restart']); // rewinding needs no debugger leaf
  for (const id of ['view.tab.breakpoints', 'view.sidebar.debug', 'column.toggleBreakpoint', 'column.seekAfter']) ok(!reg.has(id), id);
});

test('with the debugger leaf the debug commands and Run & Debug view register', () => {
  const { reg } = setup({ hasDebugger: () => true });
  for (const id of ['debug.step', 'debug.runToBreakpoint', 'view.tab.breakpoints', 'view.sidebar.debug', 'column.toggleBreakpoint']) ok(reg.has(id), id);
});

test('Ctrl+S saves the circuit, Ctrl+Shift+S asks for a name, and Save as Subcircuit has no shortcut', () => {
  const { reg, log, dispatch } = setup();
  const calls = [];
  const lib = { save: () => calls.push('save'), saveCircuitAs: () => calls.push('saveAs'), saveSubcircuit: () => calls.push('subcircuit'), newCircuit() {} };
  const r2 = new CommandRegistry();
  registerAppCommands(r2, {
    app: { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {} }, doc: { getElementById: () => null }, refresh() {}, click() {},
    palette: {}, placement: {}, canvasUi: {}, library: () => lib, clearPaletteSelection() {},
  });
  const d2 = createKeyDispatcher(r2);
  d2(key('s', { ctrlKey: true }));
  d2(key('s', { ctrlKey: true, shiftKey: true }));
  r2.run('circuit.saveSubcircuit');
  deepStrictEqual(calls, ['save', 'saveAs', 'subcircuit']);
  strictEqual(r2.get('circuit.save').title, 'Save Circuit');
  strictEqual(r2.get('circuit.save').category, 'File');
  strictEqual(r2.get('circuit.save').bind, true, 'the toolbar Save button runs the command');
  strictEqual(r2.shortcut('circuit.saveSubcircuit'), '');
  ok(log && reg && dispatch);
});

test('a second Save while the name dialog is open does not stack another prompt', () => {
  const calls = [];
  const reg = new CommandRegistry();
  registerAppCommands(reg, {
    app: { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {} }, doc: { getElementById: (id) => (id === 'save-dialog' ? { open: true } : null) },
    refresh() {}, click() {}, palette: {}, placement: {}, canvasUi: {}, library: () => ({ save: () => calls.push('save') }), clearPaletteSelection() {},
  });
  reg.run('circuit.save');
  deepStrictEqual(calls, []);
});

test('library list commands run with a name, are hidden from search, and reject a missing name', () => {
  const calls = [];
  const lib = new Proxy({}, { get: (_, name) => (...a) => calls.push([name, ...a]) });
  const reg = new CommandRegistry();
  registerAppCommands(reg, {
    app: { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {} }, doc: { getElementById: () => null }, refresh() {}, click() {},
    palette: {}, placement: {}, canvasUi: {}, library: () => lib, clearPaletteSelection() {},
  });
  strictEqual(reg.run('library.openCircuit', {}), false);
  reg.run('library.openCircuit', { name: 'Bell' });
  reg.run('library.renameCircuit', { name: 'Bell' });
  reg.run('library.deleteCircuit', { name: 'Bell' });
  reg.run('library.insertSubcircuit', { name: 'Oracle' });
  reg.run('library.editSubcircuit', { name: 'Oracle' });
  reg.run('library.deleteSubcircuit', { name: 'Oracle' });
  reg.run('library.exportSubcircuits');
  reg.run('library.importSubcircuits');
  deepStrictEqual(calls.map((c) => c[0]), ['openCircuit', 'renameCircuit', 'deleteCircuit', 'insert', 'open', 'remove', 'exportLibrary', 'importFile']);
  deepStrictEqual(reg.search('saved circuit').map((c) => c.id).filter((id) => id.startsWith('library.')), []);
});

test('F5 continues the debugger anywhere, even at the end where it restarts first; the old rewind id is an alias', () => {
  const { reg, log, dispatch } = setup({ isAtEnd: () => true });
  strictEqual(dispatch({ ...key('F5'), target: { tagName: 'INPUT' } }), true);
  deepStrictEqual(log.map((l) => l[0]), ['reset', 'bp']);
  strictEqual(reg.get('debug.runToBreakpoint').title, 'Continue / Run to Breakpoint');
  strictEqual(reg.get('debug.runToBreakpoint').category, 'Debug');
  ok(reg.has('circuit.rewind'));
  strictEqual(reg.get('circuit.rewind').id, 'debug.restart');
  strictEqual(reg.list().filter((c) => c.title.toLowerCase().includes('rewind') || c.title.includes('Restart')).length, 1);
});

test('Reset Layout, Measure Once and panel toggles exist without doubled words', () => {
  const log = [];
  const reg = new CommandRegistry();
  registerAppCommands(reg, {
    app: { numQubits: 1, currentCircuit: { columns: [] }, setStatus() {} }, doc: { getElementById: () => null }, refresh() {}, click: (s) => log.push(s),
    palette: {}, placement: {}, canvasUi: {}, library: () => ({}), clearPaletteSelection() {}, resetLayout: () => log.push('reset'), showPanel: () => {},
  });
  reg.run('view.resetLayout');
  reg.run('circuit.measureOnce');
  deepStrictEqual(log, ['reset', '#tabbtn-shots', '#btn-measure-once']);
  for (const c of reg.list()) ok(!/\b(\w+) \1\b/i.test(c.title), `doubled word in "${c.title}"`);
  ok(!reg.has('file.saveLayout') && !reg.has('file.loadLayout'));
});
