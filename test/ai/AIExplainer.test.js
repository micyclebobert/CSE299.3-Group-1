// =============================================================================
// test/ai/AIExplainer.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/AIExplainer.js. Mocks global fetch (Ollama); no network, no DOM, no LLM.
// =============================================================================
import assert from 'node:assert';
import { describe, it, afterEach } from 'node:test';
import { SparseSummary } from '../../src/ai/SparseSummary.js';
import { AIExplainer } from '../../src/ai/AIExplainer.js';
import { Cache } from '../../src/ai/Cache.js';
import { EXPLAINER_SYSTEM } from '../../src/ai/_prompts.js';
const realFetch = globalThis.fetch;
const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const tagsResponse = () => jsonResponse({ models: [{ name: 'qwen2.5:3b' }] });
function mockFetch(responseOrError) {
  let callArgs = null;
  let callCount = 0;
  const fakeFetch = async (input, init) => {
    callArgs = { input, init };
    callCount += 1;
    if (typeof input === 'string' && input.includes('/api/tags')) return tagsResponse();
    if (responseOrError instanceof Error) {
      throw responseOrError;
    }
    const response = typeof responseOrError === 'function' ? responseOrError() : responseOrError;
    return response;
  };
  fakeFetch.callArgs = () => callArgs;
  fakeFetch.callCount = () => callCount;
  globalThis.fetch = fakeFetch;
  return fakeFetch;
}
const okResponse = (content) => () => jsonResponse({ message: { content } });
function mockFetchCapturingPrompt() {
  let capturedPrompt = '';
  const fakeFetch = async (input, init) => {
    if (typeof input === 'string' && input.includes('/api/tags')) return tagsResponse();
    capturedPrompt = JSON.parse(init.body).messages.find((m) => m.role === 'user').content;
    return okResponse('ok')();
  };
  fakeFetch.prompt = () => capturedPrompt;
  globalThis.fetch = fakeFetch;
  return fakeFetch;
}
const instructions = [
  { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
  {
    gateId: 'CNOT',
    target: 1,
    controls: [{ row: 0, on: true }],
    column: 1,
    virtualColumn: 1,
  },
];
const summaries = [
  { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
  { topK: [], marginals: [] },
];
describe('AIExplainer', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  it('returns Ollama message content on success', async () => {
    const fetchMock = mockFetch(okResponse('Hadamard creates superposition.'));
    const explainer = new AIExplainer();
    const result = await explainer.explain(instructions, summaries, 2);
    assert.equal(result, 'Hadamard creates superposition.');
    const args = fetchMock.callArgs();
    const body = JSON.parse(args.init.body);
    assert.equal(body.model, 'qwen2.5:3b');
    assert.equal(body.stream, false);
    assert.equal(body.options.num_ctx, 4096);
    const user = body.messages.find((m) => m.role === 'user');
    assert.equal(body.messages[0].role, 'system');
    assert.ok(user.content.includes('H'));
    assert.ok(user.content.includes('CNOT'));
  });
  it('uses options.model when provided', async () => {
    const fetchMock = mockFetch(okResponse('custom model response'));
    const explainer = new AIExplainer();
    await explainer.explain(instructions, summaries, 2, { model: 'qwen2.5-coder:7b' });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.model, 'qwen2.5-coder:7b');
  });
  it('uses options.num_ctx when provided', async () => {
    const fetchMock = mockFetch(okResponse('custom ctx response'));
    const explainer = new AIExplainer();
    await explainer.explain(instructions, summaries, 2, { num_ctx: 8192 });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.options.num_ctx, 8192);
  });
  it('uses default num_ctx when options.num_ctx is undefined', async () => {
    const fetchMock = mockFetch(okResponse('default ctx response'));
    const explainer = new AIExplainer();
    await explainer.explain(instructions, summaries, 2, {});
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.options.num_ctx, 4096);
  });
  it('strict mode rethrows instead of returning the template', async () => {
    mockFetch(new Error('connection refused'));
    await assert.rejects(() => new AIExplainer().explain(instructions, summaries, 2, { strict: true }), /connection refused/);
  });
  it('uses injected gate descriptions in the template fallback', async () => {
    mockFetch(new Error('connection refused'));
    const r = await new AIExplainer().explain(instructions, summaries, 2, { gateDescriptions: { H: 'INJECTED-H' } });
    assert.ok(r.includes('apply INJECTED-H on qubit row 0'));
  });
  it('falls back to template when fetch throws', async () => {
    mockFetch(new Error('connection refused'));
    const explainer = new AIExplainer();
    const result = await explainer.explain(instructions, summaries, 2);
    assert.ok(typeof result === 'string');
    assert.ok(result.length > 0);
    assert.ok(result.startsWith('Circuit explanation (template fallback; Ollama unavailable):'));
    assert.ok(result.includes('apply controlled-NOT (entangles two qubits) on qubit row 1 controlled on row 0'));
  });
  it('falls back to template when Ollama returns non-ok', async () => {
    mockFetch(new Response('', { status: 500 }));
    const explainer = new AIExplainer();
    const result = await explainer.explain(instructions, summaries, 2);
    assert.ok(typeof result === 'string');
    assert.ok(result.length > 0);
  });
  it('returns empty-circuit message for no instructions', async () => {
    mockFetch(okResponse('unused'));
    const explainer = new AIExplainer();
    const result = await explainer.explain([], [], 2);
    assert.equal(result, 'Empty circuit: no instructions to explain.');
  });
  it('throws TypeError for non-array instructions', async () => {
    mockFetch(okResponse('unused'));
    const explainer = new AIExplainer();
    await assert.rejects(
      explainer.explain(null, [], 2),
      (err) => err instanceof TypeError
    );
  });
  it('cache hit returns cached value without calling fetch', async () => {
    const fetchMock = mockFetch(okResponse('should not be called'));
    const cache = new Cache();
    const key = Cache.computeKey('some-json|final|3|qwen2.5:3b|2|||' + EXPLAINER_SYSTEM);
    cache.set(key, 'cached explanation');
    const explainer = new AIExplainer();
    const result = await explainer.explain(
      instructions,
      summaries,
      2,
      { cache, canonicalJson: 'some-json' }
    );
    assert.equal(result, 'cached explanation');
    assert.equal(fetchMock.callArgs(), null);
  });
  it('caches successful Ollama response', async () => {
    mockFetch(okResponse('new explanation'));
    const cache = new Cache();
    const explainer = new AIExplainer();
    await explainer.explain(
      instructions,
      summaries,
      2,
      { cache, canonicalJson: 'some-json' }
    );
    const key = Cache.computeKey('some-json|final|3|qwen2.5:3b|2|||' + EXPLAINER_SYSTEM);
    assert.equal(cache.get(key), 'new explanation');
  });
  it('indexes summaries by virtual column, not instruction order', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const vcInstructions = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'H', target: 1, controls: [], column: 1, virtualColumn: 2 },
    ];
    // summaries[0] -> |00>, summaries[2] -> |01>, summaries[1] unused (gap at vc=1)
    const vcSummaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|10>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|01>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(vcInstructions, vcSummaries, 2);
    const prompt = fetchMock.prompt();
    assert.ok(prompt.includes('|00>'), 'vc=0 uses summaries[0] (|00>)');
    assert.ok(prompt.includes('|01>'), 'vc=2 uses summaries[2] (|01>)');
    assert.ok(!prompt.includes('|10>'), 'summaries[1] must not be used for vc=2');
  });
  it('builds one summary per virtual column with sparse array', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const instrs = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'H', target: 1, controls: [], column: 1, virtualColumn: 0 },
      { gateId: 'H', target: 0, controls: [], column: 2, virtualColumn: 2 },
    ];
    const summaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      undefined, // no summary at virtual column 1
      { topK: [{ label: '|01>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(instrs, summaries, 2);
    const prompt = fetchMock.prompt();
    const col0Header = prompt.indexOf('After virtual column 0:');
    const col2Header = prompt.indexOf('After virtual column 2:');
    assert.ok(col0Header !== -1 && col2Header !== -1, 'both column headers present');
    assert.ok(prompt.indexOf('|00>') > col0Header, '|00> after column 0 header');
    assert.ok(prompt.indexOf('|01>') > col2Header, '|01> after column 2 header');
  });
  it('buildPrompt emits one section per unique virtual column', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const instrs = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'H', target: 1, controls: [], column: 1, virtualColumn: 0 },
      { gateId: 'H', target: 0, controls: [], column: 2, virtualColumn: 2 },
    ];
    const summaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      undefined, // no summary at virtual column 1
      { topK: [{ label: '|01>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(instrs, summaries, 2);
    const prompt = fetchMock.prompt();
    assert.strictEqual(prompt.split('After virtual column 0:').length - 1, 1, 'one section for virtual column 0');
    assert.strictEqual(prompt.split('After virtual column 2:').length - 1, 1, 'one section for virtual column 2');
    assert.strictEqual(prompt.indexOf('After virtual column 1:'), -1, 'no section for missing virtual column 1');
    assert.ok(prompt.indexOf('|00>') > prompt.indexOf('After virtual column 0:'), '|00> after column 0 header');
    assert.ok(prompt.indexOf('|01>') > prompt.indexOf('After virtual column 2:'), '|01> after column 2 header');
  });
  it('prompt carries at most 16 terms per column and stays bounded at n=12', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const n = 12;
    const manyTerms = [];
    for (let i = 0; i < 100; i += 1) manyTerms.push({ label: `|T${String(i).padStart(3, '0')}>`, probability: 0.01, phase: 0 });
    const instrs = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'H', target: 1, controls: [], column: 1, virtualColumn: 1 },
    ];
    const sums = [{ topK: manyTerms, marginals: [] }, { topK: manyTerms, marginals: [] }];
    await new AIExplainer().explain(instrs, sums, n);
    const prompt = fetchMock.prompt();
    const terms = prompt.match(/\|T\d{3}>/g) || [];
    assert.equal(terms.length, 2 * 16);
    assert.ok(prompt.includes('|T015>'));
    assert.ok(!prompt.includes('|T016>'), 'term 17 must be dropped');
    assert.ok(prompt.length < 4000, `prompt length ${prompt.length} should stay bounded`);
  });
  it('prompt says kets write row 0 as the rightmost digit', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    await new AIExplainer().explain(instructions, summaries, 2, {});
    assert.match(fetchMock.prompt(), /row 0 is the RIGHTMOST digit/);
  });
  it('cache key includes promptVersion so a bump invalidates stale entries', async () => {
    const fetchMock = mockFetch(() => okResponse('v2 explanation'));
    const cache = new Cache();
    const explainer = new AIExplainer();
    const canonicalJson = 'some-json';
    await explainer.explain(instructions, summaries, 2, { cache, canonicalJson });
    const callsAfterFirst = fetchMock.callCount();
    await explainer.explain(instructions, summaries, 2, { cache, canonicalJson, promptVersion: '3' });
    assert.ok(fetchMock.callCount() > callsAfterFirst, 'bumping promptVersion must cause a cache miss');
  });
  it('cache key changes when sparse summary params differ', async () => {
    const fetchMock = mockFetch(okResponse('explanation'));
    const cache = new Cache();
    const explainer = new AIExplainer();
    const base = { cache, canonicalJson: 'some-json' };
    await explainer.explain(instructions, summaries, 2, base);
    let before = fetchMock.callCount();
    await explainer.explain(instructions, summaries, 2, base);
    assert.equal(fetchMock.callCount(), before, 'identical params hit the cache');
    before = fetchMock.callCount();
    await explainer.explain(instructions, summaries, 2, { ...base, k: 8 });
    assert.ok(fetchMock.callCount() > before, 'different k causes a cache miss');
    before = fetchMock.callCount();
    await explainer.explain(instructions, summaries, 2, { ...base, probThreshold: 1e-3 });
    assert.ok(fetchMock.callCount() > before, 'different probThreshold causes a cache miss');
    before = fetchMock.callCount();
    await explainer.explain(instructions, summaries, 3, base);
    assert.ok(fetchMock.callCount() > before, 'different numQubits causes a cache miss');
  });
  it('warmCache pre-computes and caches explanations for multiple jobs', async () => {
    const fetchMock = mockFetch(okResponse('warmed explanation'));
    const cache = new Cache();
    const jobs = [
      { instructions, summaries, numQubits: 2, cache, canonicalJson: 'circuit-a' },
      { instructions, summaries, numQubits: 2, cache, canonicalJson: 'circuit-b' },
    ];
    const results = await AIExplainer.warmCache(jobs);
    assert.equal(results.length, 2);
    for (const r of results) {
      assert.equal(r.ok, true);
      assert.equal(r.explanation, 'warmed explanation');
    }
    assert.equal(cache.get(Cache.computeKey('circuit-a|final|3|qwen2.5:3b|2|||' + EXPLAINER_SYSTEM)), 'warmed explanation');
    assert.equal(cache.get(Cache.computeKey('circuit-b|final|3|qwen2.5:3b|2|||' + EXPLAINER_SYSTEM)), 'warmed explanation');
  });
  it('warmCache dedupes repeated jobs via cache (second job is a hit)', async () => {
    const fetchMock = mockFetch(okResponse('warmed explanation'));
    const cache = new Cache();
    const job = { instructions, summaries, numQubits: 2, cache, canonicalJson: 'circuit-dup' };
    const results = await AIExplainer.warmCache([job, job]);
    assert.equal(results.length, 2);
    assert.equal(results[0].ok, true);
    assert.equal(results[1].ok, true);
    assert.equal(fetchMock.callCount(), 2, 'identical job hits the cache on the second run');
  });
  it('warmCache throws TypeError for non-array jobs', async () => {
    await assert.rejects(AIExplainer.warmCache(null), (err) => err instanceof TypeError);
  });
  it('warmCache reports per-job failure without aborting the batch', async () => {
    const fetchMock = mockFetch(okResponse('ok'));
    const cache = new Cache();
    const badJob = { instructions: null, summaries, numQubits: 2, cache, canonicalJson: 'bad' };
    const goodJob = { instructions, summaries, numQubits: 2, cache, canonicalJson: 'good' };
    const results = await AIExplainer.warmCache([badJob, goodJob]);
    assert.equal(results.length, 2);
    assert.equal(results[0].ok, false);
    assert.ok(results[0].error);
    assert.equal(results[1].ok, true);
    assert.equal(results[1].explanation, 'ok');
  });
  it('stateBoundary step filters instructions up to selectedStep in prompt', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const vcInstructions = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'X', target: 1, controls: [], column: 1, virtualColumn: 1 },
      { gateId: 'CNOT', target: 1, controls: [{ row: 0, on: true }], column: 2, virtualColumn: 2 },
    ];
    const summaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|10>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|11>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(vcInstructions, summaries, 2, { stateBoundary: 'step', selectedStep: 1 });
    const prompt = fetchMock.prompt();
    assert.ok(prompt.includes('boundary mode: step'));
    assert.ok(prompt.includes('virtual column 0: H on row 0'));
    assert.ok(prompt.includes('virtual column 1: X on row 1'));
    assert.ok(!prompt.includes('virtual column 2'), 'gate at vc=2 must be excluded at step boundary 1');
  });
  it('stateBoundary final (default) includes all instructions in prompt', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const vcInstructions = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'CNOT', target: 1, controls: [{ row: 0, on: true }], column: 1, virtualColumn: 1 },
    ];
    const summaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|11>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(vcInstructions, summaries, 2, { stateBoundary: 'final' });
    const prompt = fetchMock.prompt();
    assert.ok(prompt.includes('boundary mode: final'));
    assert.ok(prompt.includes('virtual column 0: H on row 0'));
    assert.ok(prompt.includes('virtual column 1: CNOT on row 1 controlled by [0]'));
  });
  it('selectedStep outside range is clamped to valid virtual column span', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const vcInstructions = [
      { gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 },
      { gateId: 'X', target: 1, controls: [], column: 1, virtualColumn: 1 },
    ];
    const summaries = [
      { topK: [{ label: '|00>', probability: 1, phase: 0 }], marginals: [] },
      { topK: [{ label: '|10>', probability: 1, phase: 0 }], marginals: [] },
    ];
    const explainer = new AIExplainer();
    await explainer.explain(vcInstructions, summaries, 2, { stateBoundary: 'step', selectedStep: 99 });
    const prompt = fetchMock.prompt();
    assert.ok(prompt.includes('virtual column 0: H on row 0'));
    assert.ok(prompt.includes('virtual column 1: X on row 1'));
  });
  it('a real uniform n=12 state never puts the full 2^n state in the prompt', async () => {
    const fetchMock = mockFetchCapturingPrompt();
    const n = 12;
    const size = 1 << n;
    const amp = 1 / Math.sqrt(size);
    const state = {
      numQubits: () => n,
      size: () => size,
      getRe: () => amp,
      getIm: () => 0,
    };
    const summary = SparseSummary.summarize(state);
    const instrs = [{ gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 }];
    await new AIExplainer().explain(instrs, [summary], n);
    const prompt = fetchMock.prompt();
    const kets = prompt.match(/\|[01]{12}>/g) || [];
    assert.equal(kets.length, 16);
    assert.ok(prompt.length < 4000, `prompt length ${prompt.length} must be far below a 2^n-term dump (>${size * 20})`);
  });
  it('forwards stream: true to Ollama when options.stream is set', async () => {
    const fetchMock = mockFetch(okResponse('streamed explanation'));
    const explainer = new AIExplainer();
    const result = await explainer.explain(instructions, summaries, 2, { stream: true });
    assert.equal(result, 'streamed explanation');
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.stream, true);
  });
});
