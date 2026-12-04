// =============================================================================
// test/ai/AIExplainerProvider.test.js
// -----------------------------------------------------------------------------
// OpenAI-compatible provider behaviour of AIExplainer (split from
// AIExplainer.test.js for the file-size cap). Stubs global fetch.
// =============================================================================
import assert from 'node:assert';
import { describe, it, afterEach } from 'node:test';
import { SparseSummary } from '../../src/ai/SparseSummary.js';
import { AIExplainer } from '../../src/ai/AIExplainer.js';

const realFetch = globalThis.fetch;
const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const instructions = [{ gateId: 'H', target: 0, controls: [], column: 0, virtualColumn: 0 }];
const summaries = [SparseSummary.summarize({ numQubits: () => 1, size: () => 2, getRe: () => Math.SQRT1_2, getIm: () => 0 })];

describe('AIExplainer with an OpenAI-compatible provider', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const openaiProvider = { kind: 'openai', baseUrl: 'https://api.example.com/v1/', apiKey: 'sk-test' };
  function mockOpenAI(contentFor) {
    const urls = [];
    let chatCalls = 0;
    const calls = [];
    globalThis.fetch = async (input, init) => {
      urls.push(input);
      if (input.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'gpt-a' }] }), { status: 200 });
      chatCalls += 1;
      calls.push({ input, init });
      return contentFor();
    };
    return { urls, chatCalls: () => chatCalls, calls };
  }
  it('uses the openai provider for health check and chat with auth', async () => {
    const m = mockOpenAI(() => jsonResponse({ choices: [{ message: { content: 'openai says hi' } }] }));
    const result = await new AIExplainer().explain(instructions, summaries, 1, { provider: openaiProvider, model: 'gpt-a' });
    assert.equal(result, 'openai says hi');
    assert.equal(m.urls[0], 'https://api.example.com/v1/models');
    assert.equal(m.calls[0].input, 'https://api.example.com/v1/chat/completions');
    assert.equal(m.calls[0].init.headers.Authorization, 'Bearer sk-test');
  });
  it('does not retry the fallback model for openai providers', async () => {
    const m = mockOpenAI(() => new Response('', { status: 500 }));
    await assert.rejects(
      () => new AIExplainer().explain(instructions, summaries, 1, { provider: openaiProvider, model: 'gpt-a', strict: true }),
      /Provider HTTP 500/
    );
    assert.equal(m.chatCalls(), 1);
  });
  it('names the base URL when the openai health check fails', async () => {
    globalThis.fetch = async () => { throw new Error('refused'); };
    await assert.rejects(
      () => new AIExplainer().explain(instructions, summaries, 1, { provider: openaiProvider, strict: true }),
      /Is https:\/\/api\.example\.com\/v1 reachable\?/
    );
  });
  it('explainPrompt forwards the provider', async () => {
    const m = mockOpenAI(() => jsonResponse({ choices: [{ message: { content: 'p' } }] }));
    assert.equal(await new AIExplainer().explainPrompt('hello', { provider: openaiProvider, model: 'gpt-a' }), 'p');
    assert.equal(m.calls[0].input, 'https://api.example.com/v1/chat/completions');
  });
});
