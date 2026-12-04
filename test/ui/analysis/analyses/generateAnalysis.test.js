import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { generateAnalysis, previewItems } from '../../../../src/ui/analysis/analyses/generateAnalysis.js';
import { bellApp, bellCircuit, wholeScope } from '../../../helpers/analysisFixtures.js';

const builder = (result, seen = []) => ({ build: async (prompt, n, opts) => { seen.push([prompt, n, opts]); return result; } });

test('previewItems lists gates per column', () => {
  const items = previewItems(bellCircuit(), null);
  strictEqual(items.length, 2);
  ok(items[1].startsWith('Column 2: '));
});

test('success returns a preview with Apply and Discard; nothing is applied before Apply', async () => {
  const applied = [];
  const seen = [];
  const circuit = bellCircuit();
  const app = bellApp();
  const ctx = { app, ai: { AIBuilder: builder({ ok: true, circuit, json: '{"x":1}' }, seen) }, askPrompt: async () => ' Bell state ', getModel: () => 'm:1', getProvider: () => ({ kind: 'openai', baseUrl: 'https://x.test', apiKey: 'k' }), applyCircuit: (c) => applied.push(c) };
  const r = await generateAnalysis.run(wholeScope(app.currentCircuit), ctx);
  deepStrictEqual(seen[0], ['Bell state', 2, { provider: { kind: 'openai', baseUrl: 'https://x.test', apiKey: 'k' }, model: 'm:1' }]);
  strictEqual(r.source, 'ai');
  strictEqual(r.sections[0].heading, 'Preview');
  strictEqual(r.sections[1].collapsed, true);
  deepStrictEqual(r.actions.map((a) => a.label), ['Apply', 'Discard']);
  strictEqual(applied.length, 0);
  let dismissed = 0;
  r.actions[1].run({ dismiss: () => { dismissed += 1; } });
  strictEqual(applied.length, 0);
  r.actions[0].run({ dismiss: () => { dismissed += 1; } });
  deepStrictEqual(applied, [circuit]);
  strictEqual(dismissed, 2);
});

test('errors, limits, empty prompt', async () => {
  const app = bellApp();
  const scope = wholeScope(app.currentCircuit);
  const fail = await generateAnalysis.run(scope, { app, ai: { AIBuilder: builder({ ok: false, error: 'bad json' }) }, askPrompt: async () => 'x' });
  strictEqual(fail.status, 'error');
  ok(fail.summary.includes('bad json'));
  const big = bellApp({ getQubitLimitStatus: () => ({ allowed: false, maxQubits: 1 }) });
  const limit = await generateAnalysis.run(scope, { app: big, ai: { AIBuilder: builder({ ok: true, circuit: bellCircuit() }) }, askPrompt: async () => 'x' });
  strictEqual(limit.status, 'error');
  strictEqual(await generateAnalysis.run(scope, { app, ai: { AIBuilder: builder({}) }, askPrompt: async () => '  ' }), null);
  strictEqual(generateAnalysis.applicable(scope, { app, ai: null, askPrompt() {} }), false);
});
