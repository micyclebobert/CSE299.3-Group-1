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

function buildApp(withDebugger = true) {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    Inspector: class {}, ...(withDebugger ? { Debugger, DebuggerUI } : {}),
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  const log = [];
  app.onStatus((msg) => log.push(msg));
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'X');
  app.placeGateAt(0, 2, 'H');
  return { app, log };
}

test('transport: runToEnd jumps to the last step without resetting first', () => {
  const { app } = buildApp();
  app.reset();
  app.runToEnd();
  ok(app.isAtEnd());
  strictEqual(app.getCurrentStep(), app.getTotalSteps());
});

test('transport: runToBreakpoint stops on a breakpoint and reports it in the log', () => {
  const { app, log } = buildApp();
  app.reset();
  ok(app.addBreakpoint(1));
  app.runToBreakpoint();
  strictEqual(app.getCurrentStep(), 1);
  ok(log.some((m) => m.startsWith('Paused: after column ')), log.join('|'));
  ok(app.getTransportInfo().paused.startsWith('Paused: after column '));
  app.stepDebugger();
  strictEqual(app.getTransportInfo().paused, null, 'pause text clears once the step moves');
});

test('transport: runToBreakpoint with no breakpoints runs to the end quietly', () => {
  const { app, log } = buildApp();
  app.reset();
  app.runToBreakpoint();
  ok(app.isAtEnd());
  ok(!log.some((m) => m.startsWith('Paused:')));
});

test('transport: conditional breakpoint stop names its condition and step', () => {
  const { app, log } = buildApp();
  app.reset();
  app.addConditionalBreakpoint(Condition.qubitP1(0, '>', 0.4));
  ok(app.hasActiveBreakpoints());
  app.runToBreakpoint();
  strictEqual(app.getCurrentStep(), 1);
  ok(log.some((m) => m === 'Paused: P(q0 = 1) > 0.40, after column 1 (step 1/2)'), log.join('|'));
});

test('transport: getTransportInfo reflects steps, breakpoints and memoised changed steps', () => {
  const { app } = buildApp();
  app.reset();
  app.addBreakpoint(1);
  const info = app.getTransportInfo();
  strictEqual(info.available, true);
  strictEqual(info.step, 0);
  strictEqual(info.total, app.getTotalSteps());
  strictEqual(info.atStart, true);
  deepStrictEqual(info.breakpoints, [1]);
  ok(Array.isArray(info.changed));
  strictEqual(app.getChangedSteps(), app.getChangedSteps(), 'memoised per trace');
});

test('transport: without a Debugger leaf the info reports unavailable', () => {
  const { app } = buildApp(false);
  strictEqual(app.getTransportInfo().available, false);
});

test('transport: changed steps are not memoised before the trace has been simulated', () => {
  const { app } = buildApp();
  let filled = 0;
  const calls = [];
  app._stepTrace = { get filledSnapshots() { return filled; }, getChangedSteps() { calls.push(filled); return filled > 1 ? [1] : []; } };
  deepStrictEqual(app.getChangedSteps(), []);
  filled = 3;
  deepStrictEqual(app.getChangedSteps(), [1]);
  strictEqual(app.getChangedSteps(), app.getChangedSteps());
  strictEqual(calls.length, 2);
});
