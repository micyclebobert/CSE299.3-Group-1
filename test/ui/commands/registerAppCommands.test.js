import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { registerAppCommands } from '../../../src/ui/commands/registerAppCommands.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { createKeyDispatcher } from '../../../src/ui/commands/keybindings.js';

function setup(over = {}) {
  const log = [];
  const rec = (name) => (...a) => { log.push([name, ...a]); return { conflict: false }; };
  const app = {
    numQubits: 2, canUndo: true, canRedo: true, currentCircuit: { columns: [1, 2, 3] },
    simulate: rec('simulate'), reset: rec('reset'), addQubitRow: rec('addRow'), removeQubitRow: rec('removeRow'),
    addColumn: rec('addCol'), removeColumn: rec('removeCol'), clearCircuit: rec('clear'), undo: rec('undo'), redo: rec('redo'),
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
    clearPaletteSelection: rec('clearSel'),
  });
  return { reg, log, app, dispatch: createKeyDispatcher(reg) };
}
const key = (k, mods = {}) => ({ key: k, target: { tagName: 'DIV' }, preventDefault() {}, ...mods });

test('ids are unique and every command has title and category', () => {
  const { reg } = setup();
  ok(reg.list().length >= 40);
  for (const c of reg.list()) { ok(c.title && c.category, c.id); }
});

test('toolbar commands run app actions then refresh', () => {
  const { reg, log } = setup();
  reg.run('circuit.simulate');
  reg.run('circuit.removeRow');
  reg.run('circuit.removeColumn');
  deepStrictEqual(log.map((l) => l[0]), ['simulate', 'refresh', 'removeRow', 'refresh', 'removeCol', 'refresh']);
  deepStrictEqual(log[2], ['removeRow', 1]);
  deepStrictEqual(log[4], ['removeCol', 2]);
});

test('removing the last row or an absent column only reports status', () => {
  const { reg, log } = setup({ numQubits: 1, currentCircuit: { columns: [] } });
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
  for (const id of ['debug.restart', 'debug.step', 'debug.stepPrevious', 'debug.runToEnd', 'debug.runToBreakpoint']) strictEqual(reg.isEnabled(id), false, id);
  strictEqual(reg.isEnabled('debug.playPause'), true);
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
