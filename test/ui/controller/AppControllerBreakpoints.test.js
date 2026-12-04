import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Debugger } from '../../../src/debugger/Debugger.js';
import { DebuggerUI } from '../../../src/debugger/DebuggerUI.js';
import { Condition } from '../../../src/ui/analysis/Condition.js';

import '../../../src/_main.js';

const makeElement = () => ({
  textContent: '', className: '', style: {}, dataset: {},
  appendChild(child) { return child; },
  addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
});
globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

function buildApp() {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: class {}, Debugger, DebuggerUI,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 0, 'X');
  return app;
}
const p1Above = (v) => Condition.qubitP1(0, '>', v);

test('conditional breakpoints get generated ids and a Condition label', () => {
  const app = buildApp();
  const a = app.addConditionalBreakpoint(p1Above(0.4));
  const b = app.addConditionalBreakpoint(Condition.basisProb(1, '>', 0.5));
  ok(a && b && a !== b);
  deepStrictEqual(app.getConditionalBreakpoints().map((e) => e.label), ['P(q0 = 1) > 0.40', 'P(|01⟩) > 0.50']);
  strictEqual(app.addConditionalBreakpoint({ kind: 'bogus' }), null);
});

test('a conditional breakpoint stops a run where its condition first holds', () => {
  const app = buildApp();
  app.reset();
  app.addConditionalBreakpoint(p1Above(0.4));
  app.runToBreakpoint();
  strictEqual(app.getCurrentStep(), 1);
  ok(app.getPauseText().startsWith('Paused: P(q0 = 1) > 0.40'));
});

test('disabling a conditional breakpoint stops it firing; enabling restores it', () => {
  const app = buildApp();
  const id = app.addConditionalBreakpoint(p1Above(0.4));
  app.setBreakpointEnabled(id, false);
  app.reset();
  app.runToBreakpoint();
  ok(app.isAtEnd());
  strictEqual(app.hasActiveBreakpoints(), false);
  app.setBreakpointEnabled(id, true);
  app.reset();
  app.runToBreakpoint();
  strictEqual(app.getCurrentStep(), 1);
});

test('column breakpoints can be parked and restored; list shows both kinds', () => {
  const app = buildApp();
  app.addBreakpoint(1);
  app.addConditionalBreakpoint(p1Above(0.4));
  const [col, cond] = app.getBreakpointList();
  strictEqual(col.kind, 'column');
  strictEqual(cond.kind, 'conditional');
  app.setBreakpointEnabled(col.id, false);
  deepStrictEqual(app.getBreakpoints(), []);
  strictEqual(app.getBreakpointList()[0].enabled, false);
  app.setBreakpointEnabled(col.id, true);
  deepStrictEqual(app.getBreakpoints(), [1]);
});

test('disable all / enable all / remove all', () => {
  const app = buildApp();
  app.addBreakpoint(1);
  app.addConditionalBreakpoint(p1Above(0.4));
  app.setAllBreakpointsEnabled(false);
  ok(app.getBreakpointList().every((b) => !b.enabled));
  app.setAllBreakpointsEnabled(true);
  ok(app.getBreakpointList().every((b) => b.enabled));
  app.clearAllBreakpoints();
  deepStrictEqual(app.getBreakpointList(), []);
});

test('removeBreakpointById removes either kind', () => {
  const app = buildApp();
  app.addBreakpoint(1);
  const id = app.addConditionalBreakpoint(p1Above(0.4));
  strictEqual(app.removeBreakpointById(id), true);
  strictEqual(app.removeBreakpointById('step:1'), true);
  strictEqual(app.removeBreakpointById('nope'), false);
  deepStrictEqual(app.getBreakpointList(), []);
});

test('click-to-seek: column goes to its step, conditional to the first step it holds', () => {
  const app = buildApp();
  app.addBreakpoint(2);
  const id = app.addConditionalBreakpoint(p1Above(0.4));
  app.seekToBreakpoint('step:2');
  strictEqual(app.getCurrentStep(), 2);
  strictEqual(app.seekToBreakpoint(id), true);
  strictEqual(app.getCurrentStep(), 1);
  const never = app.addConditionalBreakpoint(Condition.basisProb(1, '>', 2));
  app.seekToBreakpoint(never);
  strictEqual(app.getCurrentStep(), 1, 'stays put when the condition never holds');
});

test('conditional breakpoints survive edits; invalid ones are dropped when rows shrink', () => {
  const app = buildApp();
  app.addConditionalBreakpoint(p1Above(0.4));
  app.addQubitRow();
  app.addConditionalBreakpoint(Condition.qubitP1(1, '>', 0.5));
  app.placeGateAt(2, 0, 'Z');
  strictEqual(app.getConditionalBreakpoints().length, 2);
  app.removeQubitRow(2);
  app.removeQubitRow(1);
  strictEqual(app.getConditionalBreakpoints().length, 1);
});

test('export / import round-trips the breakpoint state', () => {
  const app = buildApp();
  app.addBreakpoint(1);
  app.addBreakpoint(2);
  app.setBreakpointEnabled('step:2', false);
  app.addConditionalBreakpoint(p1Above(0.4));
  const state = app.exportBreakpointState();
  app.clearAllBreakpoints();
  app.importBreakpointState(state);
  deepStrictEqual(app.exportBreakpointState(), state);
});

test('arming a parked (disabled) column breakpoint removes it from the disabled set', () => {
  const app = buildApp();
  ok(app.addBreakpoint(1));
  app.setBreakpointEnabled('step:1', false);
  strictEqual(app.hasBreakpoint(1), false);
  ok(app.toggleColumnBreakpoint(1));
  strictEqual(app.hasBreakpoint(1), true);
  const entry = app.getBreakpointList().find((b) => b.id === 'step:1');
  strictEqual(entry.enabled, true);
  deepStrictEqual(app.exportBreakpointState().steps, [{ step: 1, enabled: true }]);
});

test('edits keep breakpoints silently; those past the timeline wait and re-arm on undo', () => {
  const app = buildApp();
  const log = [];
  app.onStatus((m) => log.push(m));
  const end = app.getTimelineMax();
  ok(app.addBreakpoint(end));
  log.length = 0;
  app.deleteGate(1, 0);
  ok(app.getTimelineMax() < end);
  ok(!log.some((m) => m.startsWith('Invalid breakpoint')), log.join('|'));
  strictEqual(app.getBreakpoints().length, 0);
  app.undo();
  deepStrictEqual(app.getBreakpoints(), [end]);
});

test('replacing the whole document clears breakpoints and selection', () => {
  const app = buildApp();
  app.addBreakpoint(1);
  app.addConditionalBreakpoint(p1Above(0.4));
  app.selectGate(0, 0);
  app.setHighlightBasis(1);
  app.newCircuit(2);
  deepStrictEqual(app.getBreakpoints(), []);
  strictEqual(app.getConditionalBreakpoints().length, 0);
  strictEqual(app.getSelectedCell(), null);
  strictEqual(app.getHighlightBasis(), null);
});
