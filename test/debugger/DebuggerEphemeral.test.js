// =============================================================================
// test/debugger/DebuggerEphemeral.test.js
// -----------------------------------------------------------------------------
// Debugger playback and breakpoint behaviour in Ephemeral Mode (n >= 13), plus
// suppression of disabled breakpoints. Circuits are tiny so this stays fast.
// Extra file for src/debugger/Debugger.js (Debugger.test.js is near the cap).
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws, deepStrictEqual } from 'assert';
import { Debugger } from '../../src/debugger/Debugger.js';
import '../../src/debugger/_DebuggerPlayback.js';
import '../../src/debugger/_DebuggerBreakpoints.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs.
import '../../src/_main.js';

function bellCircuit(n) {
  const columns = [
    new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
    new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
    new GateColumn({ gates: [new Gate({ name: 'X', target: 2 })] }),
  ];
  return new Circuit({ numQubits: n, columns });
}

function debuggerFor(n) {
  const circuit = bellCircuit(n);
  return new Debugger(new StepTrace(scheduleColumns(flattenCircuit(circuit)), n));
}

const TOL = 1e-12;
const near = (a, b) => Math.abs(a - b) < TOL;

test('ephemeral Debugger: next() advances and updates the state in place', () => {
  const dbg = debuggerFor(13);
  strictEqual(dbg.getMode(), 'ephemeral');
  const steps = [];
  dbg.onStep((s, total) => steps.push([s, total]));
  strictEqual(dbg.next(), 1);
  ok(near(dbg.getCurrentState().getRe(0), Math.SQRT1_2));
  ok(near(dbg.getCurrentState().getRe(1), Math.SQRT1_2));
  strictEqual(dbg.next(), 2);
  ok(near(dbg.getCurrentState().getRe(3), Math.SQRT1_2));
  strictEqual(dbg.next(), 3);
  ok(near(dbg.getCurrentState().getRe(4), Math.SQRT1_2));
  ok(near(dbg.getCurrentState().getRe(7), Math.SQRT1_2));
  strictEqual(dbg.getCurrentState().getRe(3), 0);
  strictEqual(dbg.isAtEnd(), true);
  strictEqual(dbg.next(), 3, 'next() at the end is a no-op');
  deepStrictEqual(steps, [[1, 3], [2, 3], [3, 3]]);
});

test('ephemeral Debugger: reset() restores |0...0> and notifies', () => {
  const dbg = debuggerFor(13);
  dbg.next();
  dbg.next();
  let resets = 0;
  const stepEvents = [];
  dbg.onReset(() => { resets += 1; });
  dbg.onStep((s) => stepEvents.push(s));
  strictEqual(dbg.reset(), 0);
  strictEqual(dbg.getCurrentStep(), 0);
  strictEqual(resets, 1);
  deepStrictEqual(stepEvents, [0]);
  strictEqual(dbg.getCurrentState().getRe(0), 1);
  strictEqual(dbg.getCurrentState().getRe(3), 0);
  strictEqual(dbg.isAtStart(), true);
});

test('ephemeral Debugger: seek and scrub round trip through step 0 replay', () => {
  const dbg = debuggerFor(13);
  strictEqual(dbg.seek(2), 2);
  ok(near(dbg.getCurrentState().getRe(3), Math.SQRT1_2));
  strictEqual(dbg.seek(1), 1);
  ok(near(dbg.getCurrentState().getRe(1), Math.SQRT1_2));
  strictEqual(dbg.getCurrentState().getRe(3), 0);
  strictEqual(dbg.scrubToEnd(), 3);
  strictEqual(dbg.isAtEnd(), true);
  strictEqual(dbg.timeline.scrubBy(-2), 1);
  ok(near(dbg.getCurrentState().getRe(1), Math.SQRT1_2));
  strictEqual(dbg.scrubToStart(), 0);
  strictEqual(dbg.getCurrentState().getRe(0), 1);
  strictEqual(dbg.scrub(99), 3, 'scrub clamps');
});

test('ephemeral Debugger: scrub fires onStep and breakpoint callbacks after external moves', () => {
  const dbg = debuggerFor(13);
  dbg.addColumnBreakpoint(1);
  const hits = [];
  dbg.onBreakpointHit((id, step) => hits.push([id, step]));
  dbg.scrub(1);
  dbg.next(); // 2
  dbg.scrub(1);
  deepStrictEqual(hits, [[1, 1], [1, 1]]);
});

test('ephemeral Debugger: runToBreakpoint stops at a column breakpoint then continues past it', () => {
  const dbg = debuggerFor(13);
  dbg.addColumnBreakpoint(2);
  const hits = [];
  dbg.onBreakpointHit((id, step) => hits.push([id, step]));
  strictEqual(dbg.runToBreakpoint(), 2);
  deepStrictEqual(hits, [[2, 2]]);
  strictEqual(dbg.runToBreakpoint(), 3, 'resuming from a breakpoint runs to the end');
  deepStrictEqual(hits, [[2, 2]]);
});

test('ephemeral Debugger: runToBreakpoint stops on a predicate breakpoint', () => {
  const dbg = debuggerFor(13);
  dbg.addPredicateBreakpoint('bell', (re) => Math.abs(re[3] - Math.SQRT1_2) < 1e-9);
  const hits = [];
  dbg.onBreakpointHit((id, step) => hits.push([id, step]));
  strictEqual(dbg.runToBreakpoint(), 2);
  deepStrictEqual(hits, [['bell', 2]]);
});

test('dense Debugger: runToBreakpoint stops on a predicate breakpoint and reports it once', () => {
  const dbg = debuggerFor(3);
  dbg.addPredicateBreakpoint('flipped', (re) => re[4] === 0 && Math.abs(re[3] - Math.SQRT1_2) < 1e-9);
  const hits = [];
  dbg.onBreakpointHit((id, step) => hits.push([id, step]));
  strictEqual(dbg.runToBreakpoint(), 2);
  deepStrictEqual(hits, [['flipped', 2]]);
});

test('runToBreakpoint without breakpoints runs to the end in both modes', () => {
  for (const n of [3, 13]) {
    const dbg = debuggerFor(n);
    strictEqual(dbg.runToBreakpoint(), 3);
    strictEqual(dbg.isAtEnd(), true);
  }
});

test('globally disabled breakpoints never invoke the hit callback (next, seek, run, scrub)', () => {
  for (const n of [3, 13]) {
    const dbg = debuggerFor(n);
    dbg.addColumnBreakpoint(1);
    dbg.addColumnBreakpoint(2);
    dbg.addPredicateBreakpoint('always', () => true);
    let hits = 0;
    dbg.onBreakpointHit(() => { hits += 1; });
    dbg.setBreakpointsEnabled(false);
    strictEqual(dbg.areBreakpointsEnabled(), false);
    dbg.next();
    dbg.seek(2);
    dbg.reset();
    strictEqual(dbg.runToBreakpoint(), 3, 'runs straight to the end');
    dbg.scrub(1);
    dbg.scrubToEnd();
    strictEqual(hits, 0, `no hit callbacks in n=${n}`);
    dbg.setBreakpointsEnabled(true);
    dbg.reset();
    strictEqual(dbg.runToBreakpoint(), 1);
    strictEqual(hits, 1, 're-enabling restores hits');
  }
});

test('a disabled predicate breakpoint is skipped while column breakpoints still hit', () => {
  const dbg = debuggerFor(13);
  dbg.addPredicateBreakpoint('p', () => true);
  dbg.setPredicateBreakpointEnabled('p', false);
  dbg.addColumnBreakpoint(3);
  const hits = [];
  dbg.onBreakpointHit((id, step) => hits.push([id, step]));
  strictEqual(dbg.runToBreakpoint(), 3);
  deepStrictEqual(hits, [[3, 3]]);
  strictEqual(dbg.isPredicateBreakpointEnabled('p'), false);
  dbg.togglePredicateBreakpoint('p');
  dbg.reset();
  strictEqual(dbg.runToBreakpoint(), 1);
  deepStrictEqual(hits.slice(1), [['p', 1]]);
});

test('runToPreviousBreakpoint in ephemeral mode seeks back to the previous breakpoint', () => {
  const dbg = debuggerFor(13);
  dbg.addColumnBreakpoint(1);
  dbg.seek(3);
  strictEqual(dbg.runToPreviousBreakpoint(), 1);
  ok(near(dbg.getCurrentState().getRe(1), Math.SQRT1_2));
  strictEqual(dbg.runToPreviousBreakpoint(), 0);
});

test('Debugger callback registrars and seek reject bad arguments with specific errors', () => {
  const dbg = debuggerFor(3);
  for (const name of ['onStep', 'onBreakpointHit', 'onReset', 'onSeek', 'onNext']) {
    throws(() => dbg[name](null), { name: 'TypeError', message: new RegExp(`${name} callback must be a function`) });
    throws(() => dbg[name]('x'), TypeError);
  }
  throws(() => dbg.seek(1.5), { name: 'TypeError', message: /targetCol must be an integer/ });
  throws(() => dbg.scrub(0.5), { name: 'TypeError', message: /targetStep must be an integer/ });
  throws(() => new Debugger({}), { name: 'TypeError', message: /requires a StepTrace/ });
});
