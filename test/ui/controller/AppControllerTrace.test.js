import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AppControllerTrace } from '../../../src/ui/controller/AppControllerTrace.js';

function fakeState(re, im) {
  return {
    numQubits: () => 1, size: () => re.length,
    getRe: (i) => re[i], getIm: (i) => im[i],
    probabilities: () => Float64Array.from(re, (r, i) => r * r + im[i] * im[i]),
  };
}

function host() {
  const states = [fakeState([1, 0], [0, 0]), fakeState([0, 0], [0, 1])];
  const trace = {
    step: 0, scheduleLength: 1, numQubits: 1,
    get currentState() { return states[this.step]; },
    seek(s) { this.step = s; },
  };
  return { ...AppControllerTrace, _stepTrace: trace, numQubits: 1 };
}

test('trace: getStepTrace is a frozen snapshot independent of later seeks', () => {
  const h = host();
  const snap = h.getStepTrace();
  h._stepTrace.seek(1);
  strictEqual(snap.step, 0);
  strictEqual(snap.currentState.probability(0), 1);
  ok(Object.isFrozen(snap));
});

test('trace: getStateAtStep restores the prior step and rejects bad steps', () => {
  const h = host();
  const st = h.getStateAtStep(1);
  strictEqual(st.probability(1), 1);
  strictEqual(h._stepTrace.step, 0);
  strictEqual(h.getStateAtStep(-1), null);
});

test('trace: without a trace helpers return empty values', () => {
  const h = { ...AppControllerTrace, _stepTrace: null, numQubits: 2 };
  strictEqual(h.getStepTrace(), null);
  strictEqual(h.getStateAtStep(0), null);
  deepStrictEqual(h.getStateBoundary().totalSteps, 0);
});
