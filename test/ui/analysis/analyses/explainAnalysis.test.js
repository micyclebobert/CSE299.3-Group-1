import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { explainAnalysis } from '../../../../src/ui/analysis/analyses/explainAnalysis.js';
import { bellApp, wholeScope, facade } from '../../../helpers/analysisFixtures.js';

test('each column reports the state after that column, not the final state', async () => {
  const app = bellApp();
  const scope = wholeScope(app.currentCircuit);
  const r = await explainAnalysis.run(scope, { app });
  const items = r.sections[0].items;
  strictEqual(items.length, 2);
  ok(items[0].startsWith('Column 1: H on q0'));
  ok(items[0].endsWith('state becomes |00⟩ 50%, |01⟩ 50%'), items[0]);
  ok(items[1].startsWith('Column 2: CNOT flips q1 when q0 is 1 → state becomes |00⟩ 50%, |11⟩ 50%'), items[1]);
  ok(r.summary.includes('2 columns explained'));
  deepStrictEqual(r.highlights, { rows: [], columns: [0, 1] });
});

test('scope narrows the columns and rows explained', async () => {
  const app = bellApp();
  const base = wholeScope(app.currentCircuit);
  const one = await explainAnalysis.run({ ...base, columnRange: { from: 1, to: 1 } }, { app });
  strictEqual(one.sections[0].items.length, 1);
  const rows = await explainAnalysis.run({ ...base, rows: [1] }, { app });
  strictEqual(rows.sections[0].items.length, 1);
  deepStrictEqual(rows.highlights.rows, [1]);
});

test('applicable needs a circuit with columns; empty scope says so', async () => {
  const app = bellApp();
  strictEqual(explainAnalysis.applicable(wholeScope(app.currentCircuit), { app }), true);
  strictEqual(explainAnalysis.applicable({ ...wholeScope(app.currentCircuit), numColumns: 0 }, { app }), false);
  const none = await explainAnalysis.run({ ...wholeScope(app.currentCircuit), columnRange: { from: 9, to: 9 } }, { app });
  ok(none.summary.startsWith('Nothing to explain'));
});

test('phase-only gates and entanglement are described, not "no change"', async () => {
  const steps = [Float64Array.of(1, 0, 0, 0), Float64Array.of(0.5, 0.5, 0.5, 0.5), Float64Array.of(0.5, 0.5, 0.5, -0.5)];
  const app = bellApp({ getStateAtStep: (s) => (steps[s] ? facade(steps[s]) : null) });
  const r = await explainAnalysis.run(wholeScope(app.currentCircuit), { app });
  ok(r.sections[0].items[1].includes('|11⟩ picks up a phase of π (sign flip); probabilities unchanged'), r.sections[0].items[1]);
  const bell = bellApp();
  const e = await explainAnalysis.run(wholeScope(bell.currentCircuit), { app: bell });
  ok(e.sections[0].items[1].includes('q0 and q1 are now entangled (Bell state Φ+)'), e.sections[0].items[1]);
});
