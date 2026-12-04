import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { influenceAnalysis, propagate } from '../../../../src/ui/analysis/analyses/influenceAnalysis.js';
import { IOAnalyzer } from '../../../../src/ai/IOAnalyzer.js';
import { flattenCircuit } from '../../../../src/circuit/Flatten.js';
import { bellApp, bellCircuit, wholeScope } from '../../../helpers/analysisFixtures.js';

test('propagate spreads influence across multi-row gates only', () => {
  const instr = flattenCircuit(bellCircuit());
  const p0 = propagate(instr, [0]);
  deepStrictEqual(p0.influenced, [0, 1]);
  deepStrictEqual(p0.edges, [{ from: 0, to: 1, gate: 'CNOT', column: 1 }]);
  deepStrictEqual(propagate(instr, [1]).influenced, [0, 1], 'a CNOT touches both rows, so it connects them both ways');
  deepStrictEqual(propagate([], [0]).edges, []);
});

test('run words the influence and highlights rows and columns', async () => {
  const app = bellApp();
  const scope = { ...wholeScope(app.currentCircuit), rows: [0] };
  const ctx = { app, ai: { IOAnalyzer } };
  strictEqual(influenceAnalysis.applicable(scope, ctx), true);
  const r = await influenceAnalysis.run(scope, ctx);
  strictEqual(r.summary, 'q0 influences q1.');
  deepStrictEqual(r.sections[0].items, ['q0 and q1 are linked by the CNOT in column 2']);
  deepStrictEqual(r.highlights, { rows: [0, 1], columns: [1] });
  strictEqual(r.sections[1].collapsed, true);
  ok(!JSON.stringify(r).includes('hash'));
});

test('not applicable for the whole circuit or without the analyzer', () => {
  const app = bellApp();
  strictEqual(influenceAnalysis.applicable(wholeScope(app.currentCircuit), { app, ai: { IOAnalyzer } }), false);
  strictEqual(influenceAnalysis.applicable({ ...wholeScope(app.currentCircuit), rows: [0] }, { app, ai: null }), false);
});
