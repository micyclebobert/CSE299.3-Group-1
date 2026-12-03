// =============================================================================
// test/debugger/BreakpointManager.test.js
// -----------------------------------------------------------------------------
// Mirrors src/debugger/BreakpointManager.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws, deepStrictEqual } from 'assert';
import { BreakpointManager } from '../../src/debugger/BreakpointManager.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { flattenCircuit } from '../../src/circuit/Flatten.js';
import { scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs.
import '../../src/main.js';

function bellCircuit(n = 2) {
  const columns = [
    new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
    new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
  ];
  return new Circuit({ numQubits: n, columns });
}

function buildTrace(circuit) {
  const instructions = flattenCircuit(circuit);
  const schedule = scheduleColumns(instructions);
  return new StepTrace(schedule, circuit.numQubits);
}

// ---------------------------------------------------------------------------
// Construction & basic API
// ---------------------------------------------------------------------------

test('BreakpointManager constructs with StepTrace', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  ok(bm instanceof BreakpointManager);
  strictEqual(bm.isEnabled(), true);
});

test('BreakpointManager throws on invalid StepTrace', () => {
  throws(() => new BreakpointManager(null), TypeError);
  throws(() => new BreakpointManager({}), TypeError);
});

// ---------------------------------------------------------------------------
// Global enable/disable
// ---------------------------------------------------------------------------

test('BreakpointManager setEnabled toggles global state', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.setEnabled(false);
  strictEqual(bm.isEnabled(), false);
  bm.setEnabled(true);
  strictEqual(bm.isEnabled(), true);
});

test('BreakpointManager checkBreakpoints returns null when disabled', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  bm.setEnabled(false);
  strictEqual(bm.checkBreakpoints(1), null);
});

// ---------------------------------------------------------------------------
// Column breakpoints
// ---------------------------------------------------------------------------

test('BreakpointManager addColumnBreakpoint adds and returns true', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  ok(bm.addColumnBreakpoint(1));
  ok(bm.hasColumnBreakpoint(1));
});

test('BreakpointManager addColumnBreakpoint returns false for duplicate', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  strictEqual(bm.addColumnBreakpoint(1), false);
});

test('BreakpointManager addColumnBreakpoint throws on invalid column', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  throws(() => bm.addColumnBreakpoint(-1), TypeError);
  throws(() => bm.addColumnBreakpoint(1.5), TypeError);
  throws(() => bm.addColumnBreakpoint('a'), TypeError);
  throws(() => bm.addColumnBreakpoint(100), RangeError); // exceeds schedule length
});

test('BreakpointManager removeColumnBreakpoint removes and returns true', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  ok(bm.removeColumnBreakpoint(1));
  strictEqual(bm.hasColumnBreakpoint(1), false);
});

test('BreakpointManager removeColumnBreakpoint returns false for missing', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  strictEqual(bm.removeColumnBreakpoint(1), false);
});

test('BreakpointManager toggleColumnBreakpoint toggles on/off', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  ok(bm.toggleColumnBreakpoint(1)); // on
  ok(bm.hasColumnBreakpoint(1));
  strictEqual(bm.toggleColumnBreakpoint(1), false); // off
  strictEqual(bm.hasColumnBreakpoint(1), false);
});

test('BreakpointManager getColumnBreakpoints returns sorted array', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(2);
  bm.addColumnBreakpoint(0);
  bm.addColumnBreakpoint(1);
  deepStrictEqual(bm.getColumnBreakpoints(), [0, 1, 2]);
});

test('BreakpointManager clearColumnBreakpoints clears all', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(0);
  bm.addColumnBreakpoint(1);
  bm.clearColumnBreakpoints();
  strictEqual(bm.getColumnBreakpoints().length, 0);
});

// ---------------------------------------------------------------------------
// Predicate breakpoints
// ---------------------------------------------------------------------------

test('BreakpointManager addPredicateBreakpoint adds and returns true', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  const pred = (re, im, step) => step === 2;
  ok(bm.addPredicateBreakpoint('entangled', pred));
  ok(bm.hasPredicateBreakpoint('entangled'));
});

test('BreakpointManager addPredicateBreakpoint returns false for duplicate id', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  const pred = (re, im, step) => step === 2;
  bm.addPredicateBreakpoint('entangled', pred);
  strictEqual(bm.addPredicateBreakpoint('entangled', pred), false);
});

test('BreakpointManager addPredicateBreakpoint throws on invalid id', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  throws(() => bm.addPredicateBreakpoint('', () => true), TypeError);
  throws(() => bm.addPredicateBreakpoint(123, () => true), TypeError);
});

test('BreakpointManager addPredicateBreakpoint throws on non-function predicate', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  throws(() => bm.addPredicateBreakpoint('test', null), TypeError);
  throws(() => bm.addPredicateBreakpoint('test', 'not a function'), TypeError);
});

test('BreakpointManager removePredicateBreakpoint removes and returns true', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('test', () => true);
  ok(bm.removePredicateBreakpoint('test'));
  strictEqual(bm.hasPredicateBreakpoint('test'), false);
});

test('BreakpointManager togglePredicateBreakpoint flips enabled and keeps the predicate', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('test', () => true);
  strictEqual(bm.togglePredicateBreakpoint('test'), false, 'now disabled');
  strictEqual(bm.hasPredicateBreakpoint('test'), true);
  strictEqual(bm.isPredicateBreakpointEnabled('test'), false);
  strictEqual(bm.togglePredicateBreakpoint('test'), true, 're-enabled');
  strictEqual(bm.togglePredicateBreakpoint('missing'), false);
});

test('BreakpointManager checkBreakpoints ignores disabled predicates', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('always', () => true);
  strictEqual(bm.checkBreakpoints(0), 'always');
  bm.setPredicateBreakpointEnabled('always', false);
  strictEqual(bm.checkBreakpoints(0), null);
});

test('BreakpointManager getPredicateBreakpointIds returns all ids', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('a', () => true);
  bm.addPredicateBreakpoint('b', () => true);
  deepStrictEqual(bm.getPredicateBreakpointIds().sort(), ['a', 'b']);
});

test('BreakpointManager clearPredicateBreakpoints clears all', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('a', () => true);
  bm.clearPredicateBreakpoints();
  strictEqual(bm.getPredicateBreakpointIds().length, 0);
});

// ---------------------------------------------------------------------------
// checkBreakpoints
// ---------------------------------------------------------------------------

test('BreakpointManager checkBreakpoints returns column breakpoint at step', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  trace.next(); // step 1
  strictEqual(bm.checkBreakpoints(1), 1);
});

test('BreakpointManager checkBreakpoints returns null when no match', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(2);
  trace.next(); // step 1
  strictEqual(bm.checkBreakpoints(1), null);
});

test('BreakpointManager checkBreakpoints detects predicate match', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('bell', (re, im, step) => step === 2 && re[0] > 0 && re[3] > 0);
  trace.next(); // step 1
  trace.next(); // step 2 - Bell state
  strictEqual(bm.checkBreakpoints(2), 'bell');
});

test('BreakpointManager checkBreakpoints returns null for predicate at wrong step', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addPredicateBreakpoint('bell', (re, im, step) => step === 2 && re[0] > 0 && re[3] > 0);
  trace.next(); // step 1
  strictEqual(bm.checkBreakpoints(1), null);
});

// ---------------------------------------------------------------------------
// findNextBreakpoint / findPreviousBreakpoint
// ---------------------------------------------------------------------------

test('BreakpointManager findNextBreakpoint finds next column breakpoint', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(0);
  bm.addColumnBreakpoint(2);
  strictEqual(bm.findNextBreakpoint(0), 2);
  strictEqual(bm.findNextBreakpoint(1), 2);
  strictEqual(bm.findNextBreakpoint(2), -1);
});

test('BreakpointManager findPreviousBreakpoint finds previous column breakpoint', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(0);
  bm.addColumnBreakpoint(2);
  strictEqual(bm.findPreviousBreakpoint(2), 0);
  strictEqual(bm.findPreviousBreakpoint(1), 0);
  strictEqual(bm.findPreviousBreakpoint(0), -1);
});

test('BreakpointManager findNext/Previous return -1 when disabled', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  bm.setEnabled(false);
  strictEqual(bm.findNextBreakpoint(0), -1);
  strictEqual(bm.findPreviousBreakpoint(2), -1);
});

// ---------------------------------------------------------------------------
// clearAll
// ---------------------------------------------------------------------------

test('BreakpointManager clearAll clears both column and predicate breakpoints', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  bm.addPredicateBreakpoint('test', () => true);
  bm.clearAll();
  strictEqual(bm.getColumnBreakpoints().length, 0);
  strictEqual(bm.getPredicateBreakpointIds().length, 0);
});

test('BreakpointManager.exportPredicateBreakpoints returns id, predicate and enabled state', () => {
  const bm = new BreakpointManager(buildTrace(bellCircuit(2)));
  deepStrictEqual(bm.exportPredicateBreakpoints(), []);
  const pa = () => true;
  const pb = () => false;
  bm.addPredicateBreakpoint('a', pa);
  bm.addPredicateBreakpoint('b', pb);
  bm.setPredicateBreakpointEnabled('b', false);
  const exported = bm.exportPredicateBreakpoints();
  strictEqual(exported.length, 2);
  strictEqual(exported[0].id, 'a');
  strictEqual(exported[0].predicate, pa);
  strictEqual(exported[0].enabled, true);
  strictEqual(exported[1].id, 'b');
  strictEqual(exported[1].predicate, pb);
  strictEqual(exported[1].enabled, false);
});

test('BreakpointManager.exportPredicateBreakpoints is a snapshot that round-trips into a new manager', () => {
  const bm = new BreakpointManager(buildTrace(bellCircuit(2)));
  bm.addPredicateBreakpoint('a', () => true);
  const exported = bm.exportPredicateBreakpoints();
  bm.removePredicateBreakpoint('a');
  strictEqual(exported.length, 1, 'export is unaffected by later mutation');
  exported[0].enabled = false;
  const fresh = new BreakpointManager(buildTrace(bellCircuit(2)));
  for (const e of exported) {
    fresh.addPredicateBreakpoint(e.id, e.predicate);
    fresh.setPredicateBreakpointEnabled(e.id, e.enabled);
  }
  strictEqual(fresh.hasPredicateBreakpoint('a'), true);
  strictEqual(fresh.isPredicateBreakpointEnabled('a'), false);
});

test('BreakpointManager globally disabled returns no hit even for a matching column and predicate', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  bm.addColumnBreakpoint(1);
  bm.addPredicateBreakpoint('always', () => true);
  trace.next();
  strictEqual(bm.checkBreakpoints(1), 1);
  bm.setEnabled(false);
  strictEqual(bm.checkBreakpoints(1), null);
  strictEqual(bm.findNextBreakpoint(0), -1);
  bm.setEnabled(true);
  strictEqual(bm.checkBreakpoints(1), 1);
});

test('BreakpointManager disabled predicate is never evaluated', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  let calls = 0;
  bm.addPredicateBreakpoint('p', () => { calls += 1; return true; });
  bm.setPredicateBreakpointEnabled('p', false);
  trace.next();
  strictEqual(bm.checkBreakpoints(1), null);
  strictEqual(calls, 0);
  bm.togglePredicateBreakpoint('p');
  strictEqual(bm.checkBreakpoints(1), 'p');
  strictEqual(calls, 1);
});

test('BreakpointManager predicate receives the live amplitudes and step', () => {
  const trace = buildTrace(bellCircuit(2));
  const bm = new BreakpointManager(trace);
  let seen = null;
  bm.addPredicateBreakpoint('p', (re, im, step) => { seen = { re: Array.from(re), im: Array.from(im), step }; return false; });
  trace.next();
  bm.checkBreakpoints(1);
  strictEqual(seen.step, 1);
  strictEqual(seen.re.length, 4);
  ok(Math.abs(seen.re[0] - Math.SQRT1_2) < 1e-12);
  ok(Math.abs(seen.re[1] - Math.SQRT1_2) < 1e-12);
  strictEqual(seen.re[2], 0);
});

test('BreakpointManager rejects bad predicate and column arguments with specific errors', () => {
  const bm = new BreakpointManager(buildTrace(bellCircuit(2)));
  throws(() => bm.addPredicateBreakpoint('', () => true), { name: 'TypeError', message: /non-empty string/ });
  throws(() => bm.addPredicateBreakpoint('x', 'nope'), { name: 'TypeError', message: /must be a function/ });
  throws(() => bm.addColumnBreakpoint(-1), { name: 'TypeError', message: /non-negative integer/ });
  throws(() => bm.addColumnBreakpoint(99), { name: 'RangeError', message: /exceeds schedule length 2/ });
  throws(() => new BreakpointManager(null), { name: 'TypeError', message: /requires a StepTrace/ });
});
