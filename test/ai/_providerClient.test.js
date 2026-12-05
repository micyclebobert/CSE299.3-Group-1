// =============================================================================
// test/ai/_providerClient.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/_providerClient.js. Mocks global fetch (Ollama); no network,
// no DOM. Runs via node --test.
// =============================================================================

import assert from 'node:assert';
import { describe, it, afterEach } from 'node:test';
import {
  DEFAULT_MODEL,
  FALLBACK_MODEL,
  DEFAULT_NUM_CTX,
  OLLAMA_BASE,
  OLLAMA_CHAT_ENDPOINT,
  OLLAMA_TAGS_ENDPOINT,
  PROVIDER_TIMEOUT_MS,
  checkProviderHealth,
  listProviderModels,
  selectModel,
  callProvider,
  healthErrorMessage,
  modelCandidates,
} from '../../src/ai/_providerClient.js';

const realFetch = globalThis.fetch;

function mockFetch(responseOrError) {
  let callArgs = null;
  const fakeFetch = async (input, init) => {
    callArgs = { input, init };
    if (responseOrError instanceof Error) throw responseOrError;
    if (responseOrError instanceof Response) {
      return responseOrError;
    }
    // Health check endpoint: /api/tags
    if (typeof input === 'string' && input.includes('/api/tags')) {
      return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return responseOrError;
  };
  fakeFetch.callArgs = () => callArgs;
  globalThis.fetch = fakeFetch;
  return fakeFetch;
}

function okResponse(content) {
  return new Response(JSON.stringify({ message: { content } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('ollama constants', () => {
  it('DEFAULT_MODEL is qwen2.5:3b', () => {
    assert.equal(DEFAULT_MODEL, 'qwen2.5:3b');
  });
  it('FALLBACK_MODEL is qwen2.5:0.5b', () => {
    assert.equal(FALLBACK_MODEL, 'qwen2.5:0.5b');
  });
  it('DEFAULT_NUM_CTX is 4096', () => {
    assert.equal(DEFAULT_NUM_CTX, 4096);
  });
  it('OLLAMA_BASE is http://localhost:11434', () => {
    assert.equal(OLLAMA_BASE, 'http://localhost:11434');
  });
  it('OLLAMA_CHAT_ENDPOINT is derived from base', () => {
    assert.equal(OLLAMA_CHAT_ENDPOINT, 'http://localhost:11434/api/chat');
  });
  it('OLLAMA_TAGS_ENDPOINT is derived from base', () => {
    assert.equal(OLLAMA_TAGS_ENDPOINT, 'http://localhost:11434/api/tags');
  });
  it('PROVIDER_TIMEOUT_MS is 120000', () => {
    assert.equal(PROVIDER_TIMEOUT_MS, 120000);
  });
});

describe('provider health and model listing', () => {
  it('checkProviderHealth returns true on ok', async () => {
    mockFetch(new Response('{}', { status: 200 }));
    assert.equal(await checkProviderHealth(), true);
  });
  it('checkProviderHealth returns false on error', async () => {
    mockFetch(new Error('connection refused'));
    assert.equal(await checkProviderHealth(), false);
  });
  it('listProviderModels returns model names', async () => {
    mockFetch(
      new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }, { name: 'other:7b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const models = await listProviderModels();
    assert.deepEqual(models, ['qwen2.5:3b', 'other:7b']);
  });
  it('listProviderModels returns [] on unreachable Ollama', async () => {
    mockFetch(new Error('connection refused'));
    assert.deepEqual(await listProviderModels(), []);
  });
  it('selectModel picks available preferred model', async () => {
    mockFetch(
      new Response(JSON.stringify({ models: [{ name: 'qwen2.5:0.5b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const selected = await selectModel(['qwen2.5:3b', 'qwen2.5:0.5b']);
    assert.equal(selected, 'qwen2.5:0.5b');
  });
  it('selectModel falls back to first preference when Ollama unreachable', async () => {
    mockFetch(new Error('connection refused'));
    const selected = await selectModel(['qwen2.5:3b', 'qwen2.5:0.5b']);
    assert.equal(selected, 'qwen2.5:3b');
  });
});

describe('callProvider', () => {
  it('returns message content on success', async () => {
    mockFetch(okResponse('hello from ollama'));
    const content = await callProvider('explain this');
    assert.equal(content, 'hello from ollama');
  });
  it('forwards model, stream, and num_ctx in request body', async () => {
    const fetchMock = mockFetch(okResponse('done'));
    await callProvider('explain this', { model: 'qwen2.5-coder:7b', stream: true, num_ctx: 8192 });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.model, 'qwen2.5-coder:7b');
    assert.equal(body.stream, true);
    assert.equal(body.options.num_ctx, 8192);
  });
  it('forwards system, sampling and json mode', async () => {
    const fetchMock = mockFetch(okResponse('{}'));
    await callProvider('x', { system: 'sys', temperature: 0.2, seed: 3, json: true });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.messages[0].role, 'system');
    assert.equal(body.options.temperature, 0.2);
    assert.equal(body.options.seed, 3);
    assert.equal(body.format, 'json');
  });
  it('retries once without json mode when the provider rejects it', async () => {
    const bodies = [];
    globalThis.fetch = async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return bodies.length === 1 ? new Response('', { status: 400 }) : okResponse('{"a":1}');
    };
    assert.equal(await callProvider('x', { json: true }), '{"a":1}');
    assert.equal(bodies.length, 2);
    assert.equal(bodies[0].format, 'json');
    assert.equal(bodies[1].format, undefined);
  });
  it('throws on non-ok HTTP status', async () => {
    mockFetch(new Response('', { status: 500 }));
    await assert.rejects(callProvider('x'), /Ollama HTTP 500/);
  });
  it('throws on malformed response', async () => {
    mockFetch(new Response('not json', { status: 200 }));
    await assert.rejects(callProvider('x'), /malformed response/);
  });
  it('throws on streamed error lines', async () => {
    const ndjson = (t) => new Response(t, { status: 200 });
    mockFetch(ndjson('{"message":{"content":"par"}}\n{"error":"crashed"}\n'));
    await assert.rejects(callProvider('x', { stream: true }), /stream error: crashed/);
    mockFetch(ndjson('{"error":"boom"}'));
    await assert.rejects(callProvider('x', { stream: true }), /stream error: boom/);
    mockFetch(ndjson('null\n{"message":{"content":"ok"}}\n'));
    assert.equal(await callProvider('x', { stream: true }), 'ok');
  });
});

describe('openai-compatible provider', () => {
  const provider = { kind: 'openai', baseUrl: 'https://api.example.com/v1/', apiKey: 'sk-test' };
  const sse = (lines) => new Response(lines.join('\n'), { status: 200 });

  it('lists models from /models with the Bearer header', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ data: [{ id: 'gpt-a' }, { id: 'gpt-b' }] }), { status: 200 }));
    assert.deepEqual(await listProviderModels(provider), ['gpt-a', 'gpt-b']);
    const { input, init } = fetchMock.callArgs();
    assert.equal(input, 'https://api.example.com/v1/models');
    assert.equal(init.headers.Authorization, 'Bearer sk-test');
  });
  it('health check uses the provider models url and auth', async () => {
    const fetchMock = mockFetch(new Response('{}', { status: 200 }));
    assert.equal(await checkProviderHealth({ provider }), true);
    assert.equal(fetchMock.callArgs().input, 'https://api.example.com/v1/models');
    assert.equal(fetchMock.callArgs().init.headers.Authorization, 'Bearer sk-test');
  });
  it('non-stream chat posts to /chat/completions without num_ctx', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ choices: [{ message: { content: 'hello' } }] }), { status: 200 }));
    assert.equal(await callProvider('hi', { provider, model: 'gpt-a' }), 'hello');
    const { input, init } = fetchMock.callArgs();
    assert.equal(input, 'https://api.example.com/v1/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer sk-test');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'gpt-a');
    assert.equal(body.stream, false);
    assert.equal('options' in body, false);
  });
  it('omits Authorization without an apiKey', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ choices: [{ message: { content: 'x' } }] }), { status: 200 }));
    await callProvider('hi', { provider: { kind: 'openai', baseUrl: 'http://local:8080/v1' } });
    assert.equal('Authorization' in fetchMock.callArgs().init.headers, false);
  });
  it('streams SSE chunks to onChunk and stops at [DONE]', async () => {
    mockFetch(sse([
      ': comment',
      'data: {"choices":[{"delta":{"content":"he"}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"llo"}}]}',
      'data: [DONE]',
      'data: {"choices":[{"delta":{"content":"IGNORED"}}]}',
    ]));
    const chunks = [];
    const out = await callProvider('hi', { provider, stream: true, onChunk: (c) => chunks.push(c) });
    assert.equal(out, 'hello');
    assert.deepEqual(chunks, ['he', 'llo']);
  });
  it('throws on SSE error payload and on HTTP errors', async () => {
    mockFetch(sse(['data: {"error":{"message":"quota"}}']));
    await assert.rejects(callProvider('x', { provider, stream: true }), /stream error/);
    mockFetch(new Response('', { status: 401 }));
    await assert.rejects(callProvider('x', { provider }), /Provider HTTP 401/);
  });
  it('model candidates and health message depend on provider kind', () => {
    assert.deepEqual(modelCandidates(provider, 'gpt-a'), ['gpt-a']);
    assert.deepEqual(modelCandidates(undefined, 'qwen2.5:3b'), ['qwen2.5:3b', FALLBACK_MODEL]);
    assert.deepEqual(modelCandidates(undefined, FALLBACK_MODEL), [FALLBACK_MODEL]);
    assert.match(healthErrorMessage(provider), /https:\/\/api\.example\.com\/v1 reachable/);
    assert.match(healthErrorMessage(), /Is Ollama running on localhost:11434\?/);
  });
});
