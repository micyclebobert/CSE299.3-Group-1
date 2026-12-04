// =============================================================================
// test/sim/_limits.test.js
// -----------------------------------------------------------------------------
// Mirrors src/sim/_limits.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import {
  MAX_DENSE_QUBITS,
  MAX_EPHEMERAL_QUBITS,
  HARD_CLI_CAP,
  evaluate,
  isAllowed,
  sizeTier,
  sizeAdvisory,
} from '../../src/sim/_limits.js';

// ---------------------------------------------------------------------------
// Constant thresholds
// ---------------------------------------------------------------------------

test('limits exports MAX_DENSE_QUBITS = 12', () => {
  strictEqual(MAX_DENSE_QUBITS, 12);
});

test('limits exports MAX_EPHEMERAL_QUBITS = 20', () => {
  strictEqual(MAX_EPHEMERAL_QUBITS, 20);
});

test('limits exports HARD_CLI_CAP = 24', () => {
  strictEqual(HARD_CLI_CAP, 24);
});

// ---------------------------------------------------------------------------
// isAllowed() — never-throws pre-allocation guard
// ---------------------------------------------------------------------------

test('isAllowed(1) is true', () => {
  strictEqual(isAllowed(1), true);
});

test('isAllowed(12) is true', () => {
  strictEqual(isAllowed(12), true);
});

test('isAllowed(15) is true (advisory range)', () => {
  strictEqual(isAllowed(15), true);
});

test('isAllowed(20) is true (ephemeral boundary)', () => {
  strictEqual(isAllowed(20), true);
});

test('isAllowed(24) is true (hard cap boundary)', () => {
  strictEqual(isAllowed(24), true);
});

test('isAllowed(25) is false (above hard cap)', () => {
  strictEqual(isAllowed(25), false);
});

test('isAllowed(100) is false', () => {
  strictEqual(isAllowed(100), false);
});

test('isAllowed(0) is false', () => {
  strictEqual(isAllowed(0), false);
});

test('isAllowed(-1) is false', () => {
  strictEqual(isAllowed(-1), false);
});

test('isAllowed(3.5) is false (non-integer)', () => {
  strictEqual(isAllowed(3.5), false);
});

test('isAllowed("abc") is false (non-number)', () => {
  strictEqual(isAllowed('abc'), false);
});

test('isAllowed(undefined) is false', () => {
  strictEqual(isAllowed(undefined), false);
});

// ---------------------------------------------------------------------------
// evaluate() mode selection
// ---------------------------------------------------------------------------

test('evaluate(1) returns dense mode', () => {
  const p = evaluate(1);
  strictEqual(p.mode, 'dense');
  strictEqual(p.numQubits, 1);
  strictEqual(p.advisory, null);
});

test('evaluate(12) returns dense mode (boundary)', () => {
  const p = evaluate(12);
  strictEqual(p.mode, 'dense');
  strictEqual(p.advisory, null);
});

test('evaluate(13) returns ephemeral mode with the Ephemeral advisory', () => {
  const p = evaluate(13);
  strictEqual(p.mode, 'ephemeral');
  ok(p.advisory.includes('Ephemeral mode'), p.advisory);
});

test('evaluate(20) returns ephemeral mode (boundary) with advisory', () => {
  const p = evaluate(20);
  strictEqual(p.mode, 'ephemeral');
  ok(p.advisory !== null, 'advisory should be set for n=20');
  ok(typeof p.advisory === 'string', 'advisory should be a string');
});

// ---------------------------------------------------------------------------
// Advisory warning for 15 <= n <= 20
// ---------------------------------------------------------------------------

test('evaluate(15) emits advisory warning', () => {
  const p = evaluate(15);
  strictEqual(p.mode, 'ephemeral');
  ok(p.advisory !== null, 'advisory should be set for n=15');
  ok(typeof p.advisory === 'string', 'advisory should be a string');
});

test('evaluate(20) emits advisory warning', () => {
  const p = evaluate(20);
  strictEqual(p.mode, 'ephemeral');
  ok(p.advisory !== null, 'advisory should be set for n=20');
});

test('evaluate(14) still carries the Ephemeral advisory, but not the slow one', () => {
  const p = evaluate(14);
  ok(p.advisory.includes('Ephemeral mode'));
  strictEqual(p.advisory.includes('slow'), false);
});

test('sizeTier crosses at 13 (above dense), 15 (above 14) and 20 (browser limit)', () => {
  strictEqual(sizeTier(12), 0);
  strictEqual(sizeTier(13), 1);
  strictEqual(sizeTier(14), 1);
  strictEqual(sizeTier(15), 2);
  strictEqual(sizeTier(19), 2);
  strictEqual(sizeTier(20), 3);
});

test('sizeAdvisory is null in the dense range and outside the browser limit', () => {
  strictEqual(sizeAdvisory(1), null);
  strictEqual(sizeAdvisory(12), null);
  strictEqual(sizeAdvisory(21), null);
  strictEqual(sizeAdvisory(0), null);
  strictEqual(sizeAdvisory(2.5), null);
});

test('sizeAdvisory gives a label, a detail and a message that names the tier', () => {
  const at13 = sizeAdvisory(13);
  strictEqual(at13.tier, 1);
  ok(at13.label.startsWith('13 qubits'));
  ok(at13.detail.includes('12 qubits'), 'explains the dense limit');
  ok(at13.message.startsWith('Advisory: 13 qubits'));
  strictEqual(sizeAdvisory(15).tier, 2);
  ok(sizeAdvisory(15).detail.includes('14 qubits'), 'explains the slow threshold');
  strictEqual(sizeAdvisory(20).tier, 3);
  ok(sizeAdvisory(20).detail.includes('Adding another row is refused'));
});

test('evaluate(21) has no advisory warning', () => {
  const p = evaluate(21);
  strictEqual(p.advisory, null);
});

// ---------------------------------------------------------------------------
// Hard cap enforcement
// ---------------------------------------------------------------------------

test('evaluate(25) throws (exceeds hard cap 24)', () => {
  throws(() => evaluate(25), /exceeds hard cap/);
});

test('evaluate(24) is allowed (at hard cap)', () => {
  const p = evaluate(24);
  strictEqual(p.mode, 'ephemeral');
  strictEqual(p.numQubits, 24);
});

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('evaluate(0) throws', () => {
  throws(() => evaluate(0), TypeError);
});

test('evaluate(-1) throws', () => {
  throws(() => evaluate(-1), TypeError);
});

test('evaluate(3.5) throws (non-integer)', () => {
  throws(() => evaluate(3.5), TypeError);
});

test('evaluate("abc") throws (non-number)', () => {
  throws(() => evaluate('abc'), TypeError);
});
