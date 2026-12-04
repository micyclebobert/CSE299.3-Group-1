// =============================================================================
// test/ai/IOAnalyzer.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/IOAnalyzer.js. Mocks StepTrace; no DOM, no network,
// no LLM. Runs via node --test.
// =============================================================================

import assert from 'node:assert';
import { describe, it } from 'node:test';
import { IOAnalyzer } from '../../src/ai/IOAnalyzer.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seed the GateRegistry so StepTrace can resolve gate IDs.
import '../../src/_main.js';

function realBell(n) {
  const columns = [
    new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
    new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
  ];
  const circuit = new Circuit({ numQubits: n, columns });
  const instructions = flattenCircuit(circuit);
  return { instructions, trace: new StepTrace(scheduleColumns(instructions), n) };
}

function makeStepTrace(changedSteps) {
  return {
    getChangedSteps() {
      return changedSteps || [];
    },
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

const singleQInstructions = [
  { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
];

describe('IOAnalyzer', () => {
  it('Bell circuit: input row 0 affects both output rows via H+CNOT', () => {
    const stepTrace = makeStepTrace([1, 2]);
    const analysis = IOAnalyzer.analyzeIO(
      bellInstructions,
      [0],
      [0, 1],
      stepTrace
    );
    assert.deepEqual(analysis.inputRows, [0]);
    assert.deepEqual(analysis.outputRows, [0, 1]);
    assert.deepEqual(analysis.inputAffectedColumns, [0, 1]);
    assert.deepEqual(analysis.outputAffectedColumns, [0, 1]);
    assert.equal(analysis.touchedColumns.length, 2);
    assert.ok(analysis.causalChain.length > 0);
    assert.ok(analysis.summary.includes('Input rows'));
  });

  it('groups multiple gates in the same virtual column', () => {
    const instrs = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'X', target: 1, controls: [], column: 0, virtualColumn: 0 },
    ];
    const stepTrace = makeStepTrace([1]);
    const analysis = IOAnalyzer.analyzeIO(instrs, [0], [1], stepTrace);
    assert.equal(analysis.touchedColumns.length, 1);
    assert.equal(analysis.touchedColumns[0].virtualColumn, 0);
    assert.deepEqual(analysis.touchedColumns[0].touchedRows, [0, 1]);
  });

  it('no shared columns between input and output rows', () => {
    const stepTrace = makeStepTrace([1]);
    const analysis = IOAnalyzer.analyzeIO(
      singleQInstructions,
      [0],
      [1],
      stepTrace
    );
    assert.deepEqual(analysis.inputAffectedColumns, [0]);
    assert.deepEqual(analysis.outputAffectedColumns, []);
    assert.ok(analysis.summary.includes('output rows [1] are touched in 0 column(s)'));
  });

  it('respects StepTrace changed steps (filters unchanged columns)', () => {
    const instrs = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'H', target: 0, controls: [], column: 1, virtualColumn: 1 },
    ];
    // Only column 0 changed per StepTrace.
    const stepTrace = makeStepTrace([1]);
    const analysis = IOAnalyzer.analyzeIO(instrs, [0], [0], stepTrace);
    assert.equal(analysis.touchedColumns.length, 1);
    assert.equal(analysis.touchedColumns[0].virtualColumn, 0);
  });

  it('causal chain entries are descriptive strings', () => {
    const stepTrace = makeStepTrace([1, 2]);
    const analysis = IOAnalyzer.analyzeIO(bellInstructions, [0], [1], stepTrace);
    assert.equal(analysis.causalChain.length, 2);
    assert.ok(analysis.causalChain[0].includes('virtual column 0'));
    assert.ok(analysis.causalChain[0].includes('H'));
    assert.ok(analysis.causalChain[1].includes('CNOT'));
    assert.ok(analysis.causalChain[1].includes('input-affected'));
    assert.ok(analysis.causalChain[1].includes('output-affected'));
  });

  it('returns empty arrays for empty instructions', () => {
    const stepTrace = makeStepTrace([]);
    const analysis = IOAnalyzer.analyzeIO([], [0], [1], stepTrace);
    assert.deepEqual(analysis.touchedColumns, []);
    assert.deepEqual(analysis.inputAffectedColumns, []);
    assert.deepEqual(analysis.outputAffectedColumns, []);
  });

  it('enrichWithLLM passes the analysis (summary + causal chain) to the explainer', async () => {
    let receivedPrompt = null;
    const explainer = {
      explainPrompt: async (prompt, _options) => {
        receivedPrompt = prompt;
        return 'explained';
      },
    };
    const analysis = {
      summary: 'Input rows [0] affect 1 column(s); output rows [1] are touched in 1 column(s).',
      causalChain: ['virtual column 0: H on row 0', 'virtual column 1: CNOT on row 1 controlled on [row 0]'],
    };
    const result = await IOAnalyzer.enrichWithLLM(
      explainer, bellInstructions, analysis, [], 2
    );
    assert.strictEqual(result, 'explained');
    assert.ok(receivedPrompt.includes(analysis.summary));
    for (const step of analysis.causalChain) {
      assert.ok(receivedPrompt.includes(step));
    }
    assert.ok(receivedPrompt.includes('Explain the causal input/output flow'));
  });

  it('keeps every column for an ephemeral trace (no changed-step info)', () => {
    const { instructions, trace } = realBell(13);
    assert.equal(trace.mode, 'ephemeral');
    assert.deepEqual(trace.getChangedSteps(), []);
    const analysis = IOAnalyzer.analyzeIO(instructions, [0], [1], trace);
    assert.equal(analysis.touchedColumns.length, 2);
    assert.deepEqual(analysis.inputAffectedColumns, [0, 1]);
    assert.deepEqual(analysis.outputAffectedColumns, [1]);
  });

  it('keeps every column for an un-stepped dense trace', () => {
    const { instructions, trace } = realBell(2);
    assert.equal(trace.mode, 'dense');
    const analysis = IOAnalyzer.analyzeIO(instructions, [0], [1], trace);
    assert.equal(analysis.touchedColumns.length, 2);
    assert.equal(analysis.causalChain.length, 2);
  });

  it('gives the same result for dense (fully stepped) and ephemeral traces', () => {
    const dense = realBell(2);
    dense.trace.seek(dense.trace.scheduleLength);
    const eph = realBell(13);
    const a = IOAnalyzer.analyzeIO(dense.instructions, [0], [1], dense.trace);
    const b = IOAnalyzer.analyzeIO(eph.instructions, [0], [1], eph.trace);
    assert.deepEqual(a.inputAffectedColumns, b.inputAffectedColumns);
    assert.deepEqual(a.outputAffectedColumns, b.outputAffectedColumns);
    assert.deepEqual(a.causalChain, b.causalChain);
  });

  it('a fully stepped dense trace still filters columns that did not change the state', () => {
    // Z on |0> changes nothing, so column 0 is not "changed".
    const columns = [
      new GateColumn({ gates: [new Gate({ name: 'Z', target: 0 })] }),
      new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] }),
    ];
    const circuit = new Circuit({ numQubits: 1, columns });
    const instructions = flattenCircuit(circuit);
    const trace = new StepTrace(scheduleColumns(instructions), 1);
    trace.seek(trace.scheduleLength);
    const analysis = IOAnalyzer.analyzeIO(instructions, [0], [0], trace);
    assert.deepEqual(analysis.touchedColumns.map((c) => c.virtualColumn), [1]);
  });
});
