import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { verifyAnalysis } from '../../../../src/ui/analysis/analyses/verifyAnalysis.js';
import { analytic } from '../../../../src/sim/analytic.js';
import { bellApp, wholeScope } from '../../../helpers/analysisFixtures.js';

test('run reports a match, the closest state, or none', async () => {
  const app = bellApp();
  const ctx = { app, analytic };
  const match = await verifyAnalysis.run(wholeScope(app.currentCircuit, 2), ctx);
  strictEqual(match.summary, 'Matches the Bell state Φ+ ✓');
  const near = await verifyAnalysis.run(wholeScope(app.currentCircuit, 1), ctx);
  ok(near.summary.includes('Nearest:') && near.summary.includes('fidelity'), near.summary);
  ok(near.sections[0].text.length > 0);
  const missing = await verifyAnalysis.run(wholeScope(app.currentCircuit, 9), ctx);
  strictEqual(missing.status, 'error');
  strictEqual(verifyAnalysis.applicable(wholeScope(app.currentCircuit), { app }), false);
});

test('a state matching nothing reports that', async () => {
  const state = { re: Float64Array.of(0.5, 0.5, 0.5, 0.5), im: new Float64Array(4) };
  const app = bellApp({ getStateAtStep: () => ({ numQubits: () => 2, size: () => 4, getRe: (i) => state.re[i], getIm: (i) => state.im[i] }) });
  const r = await verifyAnalysis.run(wholeScope(app.currentCircuit, 1), { app, analytic: { bellState: () => ({ re: Float64Array.of(1, 0, 0, 0).map((x) => x), im: new Float64Array(4) }) } });
  ok(r.summary.includes('Nearest:'), 'always reports the nearest candidate with its fidelity');
  ok(r.sections[0].text.includes('Probabilities differ'));
  ok(Array.isArray(r.highlights.rows));
});
