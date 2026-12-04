import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { findStepAnalysis, firstStepWhere } from '../../../../src/ui/analysis/analyses/findStepAnalysis.js';
import { Condition } from '../../../../src/ui/analysis/Condition.js';
import { bellApp, facade, BELL_STEPS, wholeScope } from '../../../helpers/analysisFixtures.js';

test('firstStepWhere returns the first matching step or -1', () => {
  const at = (s) => (BELL_STEPS[s] ? facade(BELL_STEPS[s]) : null);
  strictEqual(firstStepWhere(Condition.basisProb(3, '>', 0.4), 2, at, 2), 2);
  strictEqual(firstStepWhere(Condition.basisProb(0, '>', 0.9), 2, at, 2), 0);
  strictEqual(firstStepWhere(Condition.basisProb(2, '>', 0.1), 2, at, 2), -1);
  strictEqual(firstStepWhere(Condition.step(1), 2, at, 2), 1);
  strictEqual(firstStepWhere(Condition.step(1), 5, at, 2), 1);
  strictEqual(firstStepWhere(Condition.step(4), 5, at, 2), -1, 'a missing state stops the scan');
});

test('run asks for a condition, reports the step and offers Go to step', async () => {
  const went = [];
  const app = bellApp();
  const ctx = { app, askCondition: async () => Condition.basisProb(3, '>', 0.4), goToStep: (s) => went.push(s) };
  const r = await findStepAnalysis.run(wholeScope(app.currentCircuit), ctx);
  ok(r.summary.includes('first holds after column 2 (step 2/2)'), r.summary);
  deepStrictEqual(r.highlights.columns, [1]);
  r.actions[0].run();
  deepStrictEqual(went, [2]);
  strictEqual(r.actions[0].label, 'Go to step');
});

test('never-holds, already-holds and cancelled flows', async () => {
  const app = bellApp();
  const scope = wholeScope(app.currentCircuit);
  const never = await findStepAnalysis.run(scope, { app, askCondition: async () => Condition.basisProb(2, '>', 0.1) });
  ok(never.summary.includes('never holds'));
  strictEqual(never.actions, undefined);
  const start = await findStepAnalysis.run(scope, { app, askCondition: async () => Condition.basisProb(0, '>', 0.9) });
  ok(start.summary.includes('already holds at start (step 0/'));
  strictEqual(await findStepAnalysis.run(scope, { app, askCondition: async () => null }), null);
  strictEqual(findStepAnalysis.applicable(scope, { app }), false);
});
