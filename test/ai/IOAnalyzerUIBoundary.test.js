import assert from 'node:assert';
import { describe, it } from 'node:test';
import { IOAnalyzerUI } from '../../src/ai/IOAnalyzerUI.js';
import { Cache } from '../../src/ai/Cache.js';

function makeStepTrace(changedSteps) {
  return {
    getChangedSteps() {
      return changedSteps || [];
    },
  };
}

function makeState(amplitudes, numQubits) {
  const size = 1 << numQubits;
  return {
    numQubits() { return numQubits; },
    size() { return size; },
    getRe(i) { return (amplitudes.get(i) || [0, 0])[0]; },
    getIm(i) { return (amplitudes.get(i) || [0, 0])[1]; },
  };
}

const bellInstructions = [
  { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
  {
    gateId: 'CNOT',
    target: 1,
    controls: [{ row: 0, on: true }],
    column: 1,
    virtualColumn: 1,
  },
];

describe('IOAnalyzerUI boundary', () => {
  it('default state boundary is final', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    assert.equal(ui.stateBoundary, 'final');
    const info = ui.getBoundaryInfo();
    assert.deepEqual(info, { boundary: 'final', step: null, isFinal: true });
  });

  it('setStateBoundary changes boundary', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setStateBoundary('step');
    assert.equal(ui.stateBoundary, 'step');
    const info = ui.getBoundaryInfo();
    assert.deepEqual(info, { boundary: 'step', step: null, isFinal: false });
  });

  it('setStateBoundary with invalid value throws', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    assert.throws(() => ui.setStateBoundary('invalid'), RangeError);
    assert.throws(() => ui.setStateBoundary(null), RangeError);
    assert.throws(() => ui.setStateBoundary(42), RangeError);
    assert.equal(ui.stateBoundary, 'final');
  });

  it('cache key differs between final and step boundaries', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setInputRows([0]);
    ui.setOutputRows([0, 1]);
    const stepTrace = { step: 2, getChangedSteps() { return [1, 2]; }, scheduleLength: 2 };
    ui.analyze(bellInstructions, stepTrace);
    const finalKey = ui.cacheKey;
    ui.setStateBoundary('step');
    ui.setSelectedStep(2, 2);
    ui.analyze(bellInstructions, stepTrace);
    const stepKey = ui.cacheKey;
    assert.notEqual(finalKey, stepKey);
  });

  it('setSelectedStep validates against schedule length', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setSelectedStep(1, 3);
    const info = ui.getBoundaryInfo();
    assert.deepEqual(info, { boundary: 'step', step: 1, isFinal: false });
    assert.throws(() => ui.setSelectedStep(5, 3), RangeError);
    assert.throws(() => ui.setSelectedStep(-1, 3), RangeError);
    assert.throws(() => ui.setSelectedStep(1.5, 3), RangeError);
  });

  it('getBoundaryInfo returns correct info for final', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    assert.deepEqual(ui.getBoundaryInfo(), { boundary: 'final', step: null, isFinal: true });
    ui.setStateBoundary('step');
    ui.setSelectedStep(0, 2);
    assert.deepEqual(ui.getBoundaryInfo(), { boundary: 'step', step: 0, isFinal: false });
  });

  it('setNumQubits resets boundary to default', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setStateBoundary('step');
    ui.setSelectedStep(1, 3);
    assert.equal(ui.stateBoundary, 'step');
    ui.setNumQubits(3);
    assert.equal(ui.stateBoundary, 'final');
    assert.deepEqual(ui.getBoundaryInfo(), { boundary: 'final', step: null, isFinal: true });
  });

  it('reset resets boundary to final', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setStateBoundary('step');
    ui.setSelectedStep(1, 3);
    ui.reset();
    assert.deepEqual(ui.getBoundaryInfo(), { boundary: 'final', step: null, isFinal: true });
    assert.equal(ui.numQubits, 2);
    assert.deepEqual(ui.inputRows, []);
    assert.deepEqual(ui.outputRows, []);
  });

  it('analyze with final boundary uses all columns even at step 0', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setInputRows([0]);
    ui.setOutputRows([0, 1]);
    const stepTrace = { step: 0, getChangedSteps() { return []; }, scheduleLength: 2 };
    const result = ui.analyze(bellInstructions, stepTrace);
    assert.equal(result.status, 'ok');
    assert.equal(result.analysis.touchedColumns.length, 2);
  });

  it('analyze options.stateBoundary overrides instance boundary', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2 });
    ui.setStateBoundary('final');
    ui.setInputRows([0]);
    ui.setOutputRows([0, 1]);
    const stepTrace = { step: 0, getChangedSteps() { return []; }, scheduleLength: 2 };
    ui.analyze(bellInstructions, stepTrace, { stateBoundary: 'step' });
    assert.equal(ui.stateBoundary, 'final');
    const stepKey = ui.cacheKey;
    ui.analyze(bellInstructions, stepTrace);
    const finalKey = ui.cacheKey;
    assert.notEqual(stepKey, finalKey);
  });

  it('final boundary cache key changes before vs after simulation', () => {
    const ui = new IOAnalyzerUI({ numQubits: 2, cache: new Cache() });
    ui.setInputRows([0]); ui.setOutputRows([0, 1]);
    const pre = { step: 0, getChangedSteps() { return []; }, scheduleLength: 2 };
    const post = { step: 2, getChangedSteps() { return [1, 2]; }, scheduleLength: 2 };
    ui.analyze(bellInstructions, pre); const preKey = ui.cacheKey;
    ui.analyze(bellInstructions, post); const postKey = ui.cacheKey;
    assert.notEqual(preKey, postKey, 'final boundary must key on actual state identity');
    ui.analyze(bellInstructions, pre); assert.equal(ui.cacheHit, true, 're-sim pre-state is a cache hit');
  });

  it('clearCache preserves the injected Cache instance identity', () => {
    const cache = new Cache();
    const ui = new IOAnalyzerUI({ numQubits: 2, cache });
    ui.setInputRows([0]); ui.setOutputRows([0, 1]);
    const st = { step: 2, getChangedSteps() { return [1, 2]; }, scheduleLength: 2 };
    ui.analyze(bellInstructions, st);
    assert.equal(ui.cache, cache, 'injected cache instance retained');
    ui.clearCache();
    assert.equal(ui.cache, cache, 'clearCache preserves cache identity');
    ui.analyze(bellInstructions, st); assert.equal(ui.cacheHit, false, 'cleared cache is a miss');
  });
});
