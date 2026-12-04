// =============================================================================
// test/ai/_ollama.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/_ollama.js. Mocks global fetch (Ollama); no network,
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
  OLLAMA_TIMEOUT_MS,
  checkOllamaHealth,
  listOllamaModels,
  selectModel,
  callOllami,
} from '../../src/ai/_ollama.js';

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
  it('OLLAMA_TIMEOUT_MS is 120000', () => {
    assert.equal(OLLAMA_TIMEOUT_MS, 120000);
  });
});

describe('ollama health and model listing', () => {
  it('checkOllamaHealth returns true on ok', async () => {
    mockFetch(new Response('{}', { status: 200 }));
    assert.equal(await checkOllamaHealth(), true);
  });
  it('checkOllamaHealth returns false on error', async () => {
    mockFetch(new Error('connection refused'));
    assert.equal(await checkOllamaHealth(), false);
  });
  it('listOllamaModels returns model names', async () => {
    mockFetch(
      new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }, { name: 'other:7b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const models = await listOllamaModels();
    assert.deepEqual(models, ['qwen2.5:3b', 'other:7b']);
  });
  it('listOllamaModels returns [] on unreachable Ollama', async () => {
    mockFetch(new Error('connection refused'));
    assert.deepEqual(await listOllamaModels(), []);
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

describe('callOllami', () => {
  it('returns message content on success', async () => {
    mockFetch(okResponse('hello from ollama'));
    const content = await callOllami('explain this');
    assert.equal(content, 'hello from ollama');
  });
  it('forwards model, stream, and num_ctx in request body', async () => {
    const fetchMock = mockFetch(okResponse('done'));
    await callOllami('explain this', { model: 'qwen2.5-coder:7b', stream: true, num_ctx: 8192 });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.model, 'qwen2.5-coder:7b');
    assert.equal(body.stream, true);
    assert.equal(body.options.num_ctx, 8192);
  });
  it('throws on non-ok HTTP status', async () => {
    mockFetch(new Response('', { status: 500 }));
    await assert.rejects(callOllami('x'), /Ollama HTTP 500/);
  });
  it('throws on malformed response', async () => {
    mockFetch(new Response('not json', { status: 200 }));
    await assert.rejects(callOllami('x'), /malformed response/);
  });
  it('throws on streamed error lines', async () => {
    const ndjson = (t) => new Response(t, { status: 200 });
    mockFetch(ndjson('{"message":{"content":"par"}}\n{"error":"crashed"}\n'));
    await assert.rejects(callOllami('x', { stream: true }), /stream error: crashed/);
    mockFetch(ndjson('{"error":"boom"}'));
    await assert.rejects(callOllami('x', { stream: true }), /stream error: boom/);
    mockFetch(ndjson('null\n{"message":{"content":"ok"}}\n'));
    assert.equal(await callOllami('x', { stream: true }), 'ok');
  });
});
