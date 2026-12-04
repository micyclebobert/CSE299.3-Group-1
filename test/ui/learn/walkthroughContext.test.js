import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { makeWalkthroughContext, walkthroughContext } from '../../../src/ui/learn/walkthroughContext.js';
import { Condition } from '../../../src/ui/analysis/Condition.js';
import { Selection } from '../../../src/editor/Selection.js';
import { bellCircuit, facade, BELL_STEPS, bellApp } from '../../helpers/analysisFixtures.js';

test('helpers inspect gates and evaluate conditions on the state', () => {
  const ctx = makeWalkthroughContext({ circuit: bellCircuit(), state: facade(BELL_STEPS[2]), step: 2, selection: Selection.ofRows(1), tab: 'bloch' });
  strictEqual(ctx.numQubits, 2);
  strictEqual(ctx.tab, 'bloch');
  deepStrictEqual(ctx.selectedRows, [1]);
  deepStrictEqual(ctx.rowSequence(0), ['H']);
  strictEqual(ctx.find('CNOT', (g) => g.controls[0].row === 0).length, 1);
  ok(ctx.holds(Condition.basisProb(3, '>', 0.49), Condition.entanglement(0, '>', 0.49)));
  strictEqual(ctx.holds(Condition.basisProb(1, '>', 0.1)), false);
});

test('without a state every condition is unmet', () => {
  const ctx = makeWalkthroughContext({ circuit: bellCircuit() });
  strictEqual(ctx.hasState, false);
  strictEqual(ctx.holds(Condition.step(0)), false);
});

test('walkthroughContext reads the state at the step being viewed, not the end', () => {
  const app = bellApp({ getTotalSteps: () => 2, getCurrentStep: () => 2, hasInspector: () => true, getSelection: () => Selection.empty() });
  const ctx = walkthroughContext(app, { tab: () => 'state' });
  strictEqual(ctx.step, 2);
  strictEqual(ctx.tab, 'state');
  ok(ctx.holds(Condition.basisProb(0, '>', 0.49)));
  strictEqual(walkthroughContext({ ...app, hasInspector: () => false }).hasState, false);
  const early = walkthroughContext({ ...app, getCurrentStep: () => 0 });
  strictEqual(early.step, 0);
  ok(early.holds(Condition.basisProb(0, '>', 0.99)));
  strictEqual(early.holds(Condition.basisProb(3, '>', 0.49)), false);
});
