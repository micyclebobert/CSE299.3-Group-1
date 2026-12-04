import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual, rejects } from 'assert';
import { explainAIAnalysis } from '../../../../src/ui/analysis/analyses/explainAIAnalysis.js';
import { bellApp, wholeScope } from '../../../helpers/analysisFixtures.js';

function fakeAI(calls, { fail = false } = {}) {
  class Explainer {
    static buildPrompt() { return 'PROMPT'; }
    async explain(instructions, summaries, n, options) {
      calls.push({ instructions, summaries, n, options });
      if (fail) throw new Error('Ollama HTTP 500');
      return '**ok**';
    }
  }
  const SparseSummary = { summarize: (state) => ({ tag: state.probability(0) }) };
  return { Explainer, SparseSummary };
}

test('sends one summary per column, each from its own step, and hides the prompt', async () => {
  const calls = [];
  const app = bellApp();
  const r = await explainAIAnalysis.run(wholeScope(app.currentCircuit), { app, ai: fakeAI(calls), getModel: () => 'm:1', getProvider: () => ({ kind: 'ollama', baseUrl: 'http://h' }) });
  const { summaries, options, instructions } = calls[0];
  strictEqual(instructions.length, 2);
  strictEqual(summaries[0].tag.toFixed(3), '0.500', 'column 0 summary is the state after step 1');
  strictEqual(summaries[1].tag.toFixed(3), '0.500');
  ok(summaries[0] !== summaries[1]);
  strictEqual(options.model, 'm:1');
  deepStrictEqual(options.provider, { kind: 'ollama', baseUrl: 'http://h' });
  strictEqual(options.strict, true);
  strictEqual(r.source, 'ai');
  strictEqual(r.sections[0].text, '**ok**');
  deepStrictEqual(r.sections[1], { heading: 'Prompt sent to the model', text: 'PROMPT', collapsed: true });
  ok(!r.summary.includes('Context sent'));
});

test('summaries differ between columns (not the final state everywhere)', async () => {
  const calls = [];
  const app = bellApp();
  const ai = fakeAI(calls);
  ai.SparseSummary = { summarize: (s) => ({ p01: s.probability(1), p11: s.probability(3) }) };
  await explainAIAnalysis.run(wholeScope(app.currentCircuit), { app, ai });
  const [first, second] = calls[0].summaries;
  strictEqual(first.p01 > 0.4 && first.p11 === 0, true);
  strictEqual(second.p01 === 0 && second.p11 > 0.4, true);
});

test('AI failures propagate (the registry turns them into error cards); needs the ai bundle', async () => {
  const app = bellApp();
  await rejects(() => explainAIAnalysis.run(wholeScope(app.currentCircuit), { app, ai: fakeAI([], { fail: true }) }), /Ollama HTTP 500/);
  strictEqual(explainAIAnalysis.applicable(wholeScope(app.currentCircuit), { app, ai: null }), false);
  strictEqual(explainAIAnalysis.applicable(wholeScope(app.currentCircuit), { app, ai: fakeAI([]) }), true);
  strictEqual(explainAIAnalysis.needsAI, true);
});
