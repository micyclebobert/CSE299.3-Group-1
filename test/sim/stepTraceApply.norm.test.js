// =============================================================================
// test/sim/stepTraceApply.norm.test.js
// Debug-mode per-gate normalization check. Does not import _main.js so test
// gates can be registered in an unsealed registry.
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { applyColumn } from '../../src/sim/_stepTraceApply.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { registerFixedGate } from '../../src/circuit/_GateRegistry.js';

const S = Math.SQRT1_2;
registerFixedGate('H', [S, 0, S, 0, S, 0, -S, 0]);
registerFixedGate('X', [0, 0, 1, 0, 1, 0, 0, 0]);
registerFixedGate('Big', [2, 0, 0, 0, 0, 0, 2, 0]);
registerFixedGate('Bad', [NaN, 0, 0, 0, 0, 0, 1, 0]);

const col = (...ids) => ({
  instructions: ids.map((gateId) => ({ gateId, target: 0, controls: [] })),
});

function captureWarn(fn) {
  const orig = console.warn;
  const msgs = [];
  console.warn = (m) => msgs.push(String(m));
  try { fn(); } finally { console.warn = orig; }
  return msgs;
}

function normSq(re, im) {
  let s = 0;
  for (let i = 0; i < re.length; i++) s += re[i] * re[i] + im[i] * im[i];
  return s;
}

test('checkNorm on: normal circuit gives no warning and same state', () => {
  const schedule = [col('H'), col('X'), col('H')];
  let on;
  const msgs = captureWarn(() => { on = evaluate(schedule, 1, { checkNorm: true }); });
  const off = evaluate(schedule, 1);
  strictEqual(msgs.length, 0);
  for (let i = 0; i < 2; i++) {
    strictEqual(on.getRawRe()[i], off.getRawRe()[i]);
    strictEqual(on.getRawIm()[i], off.getRawIm()[i]);
  }
});

test('checkNorm on: drifting gate warns once per gate and renormalizes', () => {
  const re = new Float64Array([1, 0]);
  const im = new Float64Array(2);
  const msgs = captureWarn(() => applyColumn(re, im, 1, col('Big', 'H', 'Big'), true));
  strictEqual(msgs.length, 2);
  ok(Math.abs(normSq(re, im) - 1) < 1e-12);
});

test('checkNorm off: drift is left alone and silent', () => {
  const re = new Float64Array([1, 0]);
  const im = new Float64Array(2);
  const msgs = captureWarn(() => applyColumn(re, im, 1, col('Big'), false));
  strictEqual(msgs.length, 0);
  ok(normSq(re, im) > 1.5);
});

test('checkNorm on: NaN tuple throws via Evaluator and StepTrace', () => {
  const schedule = [col('Bad')];
  throws(() => evaluate(schedule, 1, { checkNorm: true }), Error);
  const trace = new StepTrace(schedule, 1, { checkNorm: true });
  throws(() => trace.next(), Error);
});

test('StepTrace checkNorm renormalizes drift during next()', () => {
  const trace = new StepTrace([col('Big')], 1, { checkNorm: true });
  const msgs = captureWarn(() => trace.next());
  strictEqual(msgs.length, 1);
  ok(Math.abs(trace.currentState.normSquared() - 1) < 1e-12);
});
