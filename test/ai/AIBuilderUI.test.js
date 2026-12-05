// =============================================================================
// test/ai/AIBuilderUI.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/AIBuilderUI.js. Mocks global fetch (Ollama); uses real
// AIBuilder + Serializer.fromJson. No DOM, no network, no LLM. Runs via
// node --test.
// =============================================================================

import assert from 'node:assert';
import { describe, it } from 'node:test';
import { AIBuilderUI } from '../../src/ai/AIBuilderUI.js';
import { Cache } from '../../src/ai/Cache.js';

function mockFetch(responseOrError) {
  let callCount = 0;
  const fakeFetch = async (input, init) => {
    callCount += 1;
    // Health check endpoint: /api/tags
    if (typeof input === 'string' && input.includes('/api/tags')) {
      return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (responseOrError instanceof Error) throw responseOrError;
    return responseOrError.clone();
  };
  fakeFetch.callCount = () => callCount;
  globalThis.fetch = fakeFetch;
  return fakeFetch;
}

function okResponse(content) {
  return new Response(JSON.stringify({ message: { content } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const bellJson = {
  format: 'simqc-circuit',
  version: 1,
  bitOrder: 'little-endian',
  numQubits: 2,
  columns: [
    [{ gate: 'H', target: 0 }],
    [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }],
  ],
};

describe('AIBuilderUI', () => {
  it('builds a Circuit and transitions status to ok', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const events = [];
    const ui = new AIBuilderUI({
      numQubits: 2,
      cache: new Cache(),
      onChange: (s) => events.push({ name: 'change', status: s.status }),
      onBuildOk: (s) => events.push({ name: 'ok', status: s.status }),
      onBuildStart: (s) => events.push({ name: 'start', status: s.status }),
    });
    ui.setPrompt('Bell state on 2 qubits');
    assert.equal(ui.status, 'idle');
    assert.equal(ui.error, null);

    await ui.build();
    assert.equal(ui.status, 'ok');
    assert.equal(ui.error, null);
    assert.ok(ui.circuit);
    assert.equal(ui.circuit.numQubits, 2);
    assert.ok(ui.generatedJson);
    assert.equal(ui.cacheHit, false);
    assert.ok(ui.cacheKey);
    assert.equal(ui.cacheKey.length, 64);

    const statuses = events.map((e) => e.name);
    assert.ok(statuses.includes('start'));
    assert.ok(statuses.includes('ok'));
    assert.ok(statuses.includes('change'));
  });

  it('serves cached result on repeat build (cache hit, no fetch)', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    const hits = [];
    const ui = new AIBuilderUI({
      numQubits: 2,
      cache: new Cache(),
      onCacheHit: (key) => hits.push(key),
      onCacheMiss: (key) => misses.push(key),
    });
    ui.setPrompt('Bell state on 2 qubits');
    const misses = [];
    ui.onCacheMiss = (key) => misses.push(key);
    await ui.build();
    // 1 health check + 1 chat call
    assert.equal(fetchMock.callCount(), 2);
    assert.equal(ui.cacheHit, false);
    assert.equal(misses.length, 1);

    await ui.build();
    // cache hit: no new fetch calls
    assert.equal(fetchMock.callCount(), 2, 'fetch must not be called on cache hit');
    assert.equal(ui.cacheHit, true);
    assert.equal(hits.length, 1);
    assert.equal(ui.status, 'ok');
    assert.ok(ui.circuit);
  });

  it('reports cache miss on first build', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const misses = [];
    const ui = new AIBuilderUI({ numQubits: 2, cache: new Cache(), onCacheMiss: (key) => misses.push(key) });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    assert.equal(misses.length, 1);
    assert.equal(misses[0].length, 64);
    assert.equal(ui.cacheHit, false);
  });

  it('cache key matches Cache.computeKey for the builder input', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const ui = new AIBuilderUI({ numQubits: 2, cache: new Cache() });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    const expected = Cache.computeKey(
      `Bell state on 2 qubits|2|qwen2.5:3b|builder-v1`
    );
    assert.equal(ui.cacheKey, expected);
    assert.equal(ui.cacheKey.length, 64);
  });

  it('reports error when Ollama is unavailable', async () => {
    mockFetch(new Error('connection refused'));
    const errors = [];
    const ui = new AIBuilderUI({ numQubits: 2, onBuildError: (err) => errors.push(err) });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    assert.equal(ui.status, 'error');
    assert.ok(ui.error.includes('Ollama unavailable'));
    assert.equal(ui.cacheHit, false);
    assert.equal(errors.length, 1);
  });

  it('reports error when model output is not JSON', async () => {
    mockFetch(okResponse('not json at all'));
    const ui = new AIBuilderUI({ numQubits: 2 });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    assert.equal(ui.status, 'error');
    assert.ok(ui.error.includes('Could not extract JSON'));
    assert.equal(ui.generatedJson, 'not json at all');
  });

  it('rejects empty prompt without calling Ollama', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    const ui = new AIBuilderUI({ numQubits: 2 });
    await ui.build();
    assert.equal(fetchMock.callCount(), 0);
    assert.equal(ui.status, 'error');
    assert.equal(ui.error, 'prompt must be a non-empty string');
  });

  it('setPrompt and setNumQubits reset build state', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const ui = new AIBuilderUI({ numQubits: 2 });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    assert.equal(ui.status, 'ok');

    ui.setPrompt('');
    assert.equal(ui.status, 'idle');
    assert.equal(ui.circuit, null);
    assert.equal(ui.generatedJson, null);
    assert.equal(ui.error, null);
    assert.equal(ui.cacheHit, null);

    ui.setPrompt('Bell state on 2 qubits');
    ui.setNumQubits(3);
    assert.equal(ui.numQubits, 3);
    assert.equal(ui.status, 'idle');
  });

  it('setPrompt/setNumQubits throw on invalid input', () => {
    const ui = new AIBuilderUI();
    assert.throws(() => ui.setPrompt(123), TypeError);
    assert.throws(() => ui.setNumQubits(0), RangeError);
    assert.throws(() => ui.setNumQubits(-1), RangeError);
    assert.throws(() => ui.setNumQubits(2.5), RangeError);
  });

  it('getStateSnapshot has the expected shape', () => {
    const ui = new AIBuilderUI({ numQubits: 3 });
    const snap = ui.getStateSnapshot();
    assert.deepEqual(snap, {
      prompt: '',
      numQubits: 3,
      status: 'idle',
      generatedJson: null,
      circuit: null,
      error: null,
      cacheHit: null,
      cacheKey: null,
    });
  });

  it('clearCache forces a refetch', async () => {
    let calls = 0;
    globalThis.fetch = async (input) => {
      // Health check endpoint: /api/tags
      if (typeof input === 'string' && input.includes('/api/tags')) {
        return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      calls += 1;
      return okResponse(JSON.stringify(bellJson));
    };
    const ui = new AIBuilderUI({ numQubits: 2, cache: new Cache() });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    // 1 health check + 1 chat call
    assert.equal(calls, 1);
    assert.equal(ui.cacheHit, false);
    await ui.build();
    // cache hit: no new chat calls
    assert.equal(calls, 1, 'second build is served from the cache');
    assert.equal(ui.cacheHit, true);
    ui.clearCache();
    await ui.build();
    // 1 health check + 1 chat call after cache clear
    assert.equal(calls, 2, 'cleared cache must refetch');
    assert.equal(ui.cacheHit, false);
  });

  it("clearCache preserves the injected Cache instance identity", () => {
    const cache = new Cache();
    const ui = new AIBuilderUI({ numQubits: 2, cache });
    assert.equal(ui.cache, cache, "injected cache instance retained");
    ui.clearCache();
    assert.equal(ui.cache, cache, "clearCache preserves cache identity");
    cache.set("k1", "v1");
    ui.clearCache();
    assert.equal(cache.has("k1"), false, "entries removed after clear");
    assert.equal(ui.cache, cache, "identity still preserved after second clear");
  });

  it('reset clears all state', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const ui = new AIBuilderUI({ numQubits: 2 });
    ui.setPrompt('Bell state on 2 qubits');
    await ui.build();
    ui.reset();
    assert.equal(ui.prompt, '');
    assert.equal(ui.numQubits, 2);
    assert.equal(ui.status, 'idle');
    assert.equal(ui.cacheKey, null);
    assert.equal(ui.cacheHit, null);
  });

  it('ignores an in-flight build that was superseded by setPrompt', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    globalThis.fetch = async (input) => {
      if (typeof input === 'string' && input.includes('/api/tags')) {
        return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), { status: 200 });
      }
      await gate;
      return okResponse(JSON.stringify(bellJson));
    };
    const cache = new Cache();
    let oks = 0;
    const ui = new AIBuilderUI({ numQubits: 2, cache, onBuildOk: () => { oks += 1; } });
    ui.setPrompt('old');
    const p = ui.build();
    ui.setPrompt('new');
    release();
    await p;
    assert.equal(ui.status, 'idle');
    assert.equal(ui.circuit, null);
    assert.equal(ui.generatedJson, null);
    assert.equal(oks, 0);
  });
});
