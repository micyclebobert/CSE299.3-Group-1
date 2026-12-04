import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws, ok } from 'assert';
import { AnalysisRegistry } from '../../../src/ui/analysis/AnalysisRegistry.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { Scope } from '../../../src/ui/analysis/Scope.js';
import { Selection } from '../../../src/editor/Selection.js';
import { Result } from '../../../src/ui/analysis/Result.js';

const circuit = { numQubits: 2, columns: [1, 2] };
const scope = Scope.fromSelection(Selection.ofRows(0), circuit, 1);

test('register validates, lists, filters by applicable', () => {
  const r = new AnalysisRegistry();
  r.register({ id: 'a', title: 'A', run: async () => ({ summary: 's' }) });
  r.register({ id: 'b', title: 'B', applicable: (s) => s.rows.length > 1, run: async () => ({}) });
  throws(() => r.register({ id: 'a', run() {} }));
  throws(() => r.register({ id: 'c' }));
  deepStrictEqual(r.list().map((a) => a.id), ['a', 'b']);
  deepStrictEqual(r.applicableFor(scope).map((a) => a.id), ['a']);
  strictEqual(r.get('a').needsAI, false);
});

test('run returns normalized results and converts failures', async () => {
  const r = new AnalysisRegistry();
  r.register({ id: 'a', title: 'A', run: async () => ({ summary: 'hi', highlights: { rows: [0] } }) });
  r.register({ id: 'bad', title: 'Bad', run: async () => { throw new Error('nope'); } });
  const ok = await r.run('a', scope);
  deepStrictEqual(Result.validate(ok), []);
  strictEqual(ok.scopeText, 'row q0, after step 1');
  strictEqual(ok.title, 'A');
  const bad = await r.run('bad', scope);
  strictEqual(bad.status, 'error');
  strictEqual(bad.summary, 'nope');
  strictEqual((await r.run('zzz', scope)).status, 'error');
});

test('registers an "Analyze: <title>" command acting on the current scope', async () => {
  const cmds = new CommandRegistry();
  const reg = new AnalysisRegistry(cmds);
  const got = [];
  const ctx = { getScope: () => scope, onResult: (x) => got.push(x) };
  reg.register({ id: 'x', title: 'Thing', run: async (s) => ({ summary: `rows ${s.rows.length}` }) }, ctx);
  reg.register({ id: 'multi', title: 'Multi', applicable: (s) => s.rows.length > 1, run: async () => ({}) }, ctx);
  strictEqual(cmds.get('analyze.x').title, 'Analyze: Thing');
  strictEqual(cmds.isEnabled('analyze.x'), true);
  strictEqual(cmds.isEnabled('analyze.multi'), false);
  strictEqual(cmds.run('analyze.x'), true);
  await new Promise((res) => setTimeout(res, 0));
  strictEqual(got.length, 1);
  strictEqual(got[0].summary, 'rows 1');
});

test('a null return means cancelled: no result, no command output', async () => {
  const cmds = new CommandRegistry();
  const reg = new AnalysisRegistry(cmds);
  const got = [];
  reg.register({ id: 'c', title: 'C', run: async () => null }, { getScope: () => scope, onResult: (r) => got.push(r) });
  strictEqual(await reg.run('c', scope), null);
  cmds.run('analyze.c', {});
  await new Promise((r) => setTimeout(r, 0));
  strictEqual(got.length, 0);
});

test('description passes through to get() and list()', () => {
  const r = new AnalysisRegistry();
  r.register({ id: 'a', title: 'A', description: 'Does A', run: async () => ({}) });
  strictEqual(r.get('a').description, 'Does A');
  strictEqual(r.list()[0].description, 'Does A');
});

test('every shipped analysis has a non-empty description', async () => {
  const names = ['explain', 'explainAI', 'findStep', 'generate', 'influence', 'verify'];
  for (const n of names) {
    const mod = await import(`../../../src/ui/analysis/analyses/${n}Analysis.js`);
    const a = mod[`${n}Analysis`];
    ok(typeof a.description === 'string' && a.description.length > 20, n);
    ok(!/wire/i.test(a.description), n);
  }
});
