import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gatePalette.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Debugger } from '../../../src/debugger/Debugger.js';
import { DebuggerUI } from '../../../src/debugger/DebuggerUI.js';

import '../../../src/main.js';

function makeElement() {
  const el = {
    textContent: '', className: '', style: {}, dataset: {},
    appendChild(child) { return child; },
    addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
  return el;
}

globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

function buildApp() {
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  const statusEl = makeElement();
  const interaction = new Interaction();
  const app = new AppController({
    history: new History(), interaction, catalog: gateCatalog(), theme: null,
    Inspector: class {}, Debugger, DebuggerUI,
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl,
  });
  return { app, statusEl, interaction };
}

test('debugger: simulate advances stepTrace to end', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  strictEqual(app.getCurrentStep(), app.getTotalSteps());
  ok(app.isAtEnd());
});

test('debugger: simulate routes through Debugger until end', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  strictEqual(app.getDebuggerStep(), app.getDebuggerTotal());
  ok(app.isDebuggerAtEnd());
});

test('debugger: reset() returns to step 0', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  app.reset();
  strictEqual(app.getDebuggerStep(), 0);
  ok(app.isDebuggerAtStart());
});

test('debugger: stepDebugger() advances by 1', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.getDebuggerStep(), app.getDebuggerTotal());
  app.reset();
  strictEqual(app.getDebuggerStep(), 0);
  app.stepDebugger();
  strictEqual(app.getDebuggerStep(), 1);
  ok(!app.isDebuggerAtStart());
});

test('debugger: step() delegates to stepDebugger()', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.reset();
  app.step();
  strictEqual(app.getDebuggerStep(), 1);
});

test('debugger: addBreakpoint invalid columns return false', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.addBreakpoint(-1), false);
  strictEqual(app.addBreakpoint(999), false);
  ok(statusEl.textContent.includes('Invalid'));
});

test('debugger: addBreakpoint(0) on empty circuit works', () => {
  const { app } = buildApp();
  strictEqual(app.getTimelineMax(), 0);
  strictEqual(app.addBreakpoint(0), true);
  ok(app.hasBreakpoint(0));
});

test('debugger: getTimelineMax returns schedule length', () => {
  const { app } = buildApp();
  strictEqual(app.getTimelineMax(), 0);
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.getTimelineMax(), 1);
  app.placeGateAt(1, 1, 'H');
  strictEqual(app.getTimelineMax(), 2);
});

test('debugger: breakpoints preserved/dropped across circuit edit', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.addBreakpoint(0);
  app.addBreakpoint(1);
  app.placeGateAt(1, 1, 'H');
  strictEqual(app.getBreakpoints().length, 2);
  ok(app.hasBreakpoint(0));
  ok(app.hasBreakpoint(1));
  app.resetCircuit(2);
  strictEqual(app.hasBreakpoint(0), true);
  strictEqual(app.hasBreakpoint(1), false);
  strictEqual(app.getBreakpoints().length, 1);
});

test('debugger: getBreakpointsWithStatus active flag', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.addBreakpoint(0);
  app.addBreakpoint(1);
  app.reset();
  deepStrictEqual(app.getBreakpointsWithStatus(), [
    { column: 0, active: true }, { column: 1, active: false },
  ]);
  app.stepDebugger();
  deepStrictEqual(app.getBreakpointsWithStatus(), [
    { column: 0, active: false }, { column: 1, active: true },
  ]);
});

test('debugger: clearAllBreakpoints', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.addBreakpoint(0);
  app.addBreakpoint(1);
  strictEqual(app.getBreakpoints().length, 2);
  app.clearAllBreakpoints();
  strictEqual(app.getBreakpoints().length, 0);
  ok(!app.hasBreakpoint(0));
});

test('debugger: seek/getCurrentStep/getTotalSteps/isAtStart/isAtEnd', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  strictEqual(app.getTotalSteps(), 1);
  ok(app.isAtEnd());
  ok(!app.isAtStart());
  app.seek(0);
  strictEqual(app.getCurrentStep(), 0);
  ok(app.isAtStart());
  ok(!app.isAtEnd());
});

test('debugger: runToBreakpoint stops at the breakpoint and then passes it', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 0, 'X');
  app.addBreakpoint(1);
  app.reset();
  app.runToBreakpoint();
  strictEqual(app.getDebuggerStep(), 1);
  app.runToBreakpoint();
  strictEqual(app.getDebuggerStep(), app.getDebuggerTotal());
});

test('debugger: predicate breakpoint controls work through the controller', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.addPredicateBreakpoint('p1', () => false), true);
  deepStrictEqual(app.getPredicateBreakpointIds(), ['p1']);
  strictEqual(app.isPredicateBreakpointEnabled('p1'), true);
  strictEqual(app.setPredicateBreakpointEnabled('p1', false), true);
  strictEqual(app.isPredicateBreakpointEnabled('p1'), false);
  strictEqual(app.togglePredicateBreakpoint('p1'), true);
  app.clearPredicateBreakpoints();
  deepStrictEqual(app.getPredicateBreakpointIds(), []);
});

test('debugger: predicate breakpoints and their enabled state survive a circuit edit; playback stops', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.addPredicateBreakpoint('keep', () => false);
  app.addPredicateBreakpoint('off', () => false);
  app.setPredicateBreakpointEnabled('off', false);
  app.playPause();
  ok(app._playInterval, 'playback started');
  app.placeGateAt(1, 0, 'X');
  strictEqual(app._playInterval, null, 'editing stops playback of the old circuit');
  deepStrictEqual(app.getPredicateBreakpointIds().sort(), ['keep', 'off']);
  strictEqual(app.isPredicateBreakpointEnabled('keep'), true);
  strictEqual(app.isPredicateBreakpointEnabled('off'), false);
});

test('breakpoint columns follow editor columns, not step indices', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(2, 1, 'X'); // column 1 is an empty gap column: step 1 runs editor column 2
  app.addBreakpoint(1);
  deepStrictEqual(app.getBreakpointColumns(), [2]);
});

test('debugger: an edit leaves the trace at its final step and notifies once per simulate', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 0, 'X');
  strictEqual(app.getDebuggerStep(), app.getDebuggerTotal());
  app.reset();
  let calls = 0;
  app.onInspector(() => { calls += 1; });
  app.simulate();
  strictEqual(calls, 1);
  strictEqual(app.getDebuggerStep(), app.getDebuggerTotal());
});

test('debugger: Play stops when a breakpoint is reached', async () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 0, 'X');
  app.placeGateAt(2, 0, 'H');
  app.addBreakpoint(2);
  app.reset();
  app.playPause();
  // Poll instead of a fixed sleep so a loaded machine cannot flake the test.
  const deadline = Date.now() + 5000;
  while (app._playInterval !== null && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  strictEqual(app.getDebuggerStep(), 2);
  strictEqual(app._playInterval, null);
});

test('debugger: toggleColumnBreakpoint maps an editor column to its step and back', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'H');
  strictEqual(app.toggleColumnBreakpoint(1), true);
  deepStrictEqual(app.getBreakpointColumns(), [1]);
  strictEqual(app.toggleColumnBreakpoint(1), false);
  deepStrictEqual(app.getBreakpointColumns(), []);
});

test('debugger: toggleColumnBreakpoint on a column without gates reports instead of throwing', () => {
  const { app, statusEl } = buildApp();
  app.placeGateAt(0, 0, 'H');
  strictEqual(app.toggleColumnBreakpoint(5), false);
  ok(statusEl.textContent.includes('Column 6'));
  deepStrictEqual(app.getBreakpointColumns(), []);
});
