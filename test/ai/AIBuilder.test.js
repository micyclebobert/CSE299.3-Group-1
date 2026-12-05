// =============================================================================
// test/ai/AIBuilder.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/AIBuilder.js (stretch capability). Mocks global fetch
// (Ollama); uses real Serializer.fromJson. No DOM, no network, no LLM.
// Runs via node --test.
// =============================================================================

import assert from 'node:assert';
import { describe, it, afterEach } from 'node:test';
import { AIBuilder } from '../../src/ai/AIBuilder.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { HARD_CLI_CAP } from '../../src/sim/_limits.js';

const realFetch = globalThis.fetch;

function mockFetch(responseOrError) {
  let callArgs = null;
  const fakeFetch = async (input, init) => {
    callArgs = { input, init };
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

describe('AIBuilder', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  it('prompt lists the full gate set', async () => {
    const f = mockFetch(okResponse(JSON.stringify(bellJson)));
    await AIBuilder.build('bell', 2);
    const content = JSON.parse(f.callArgs().init.body).messages.find((m) => m.role === 'system').content;
    for (const gate of ['S', 'T', 'CZ', 'SWAP', 'Toffoli', 'Cu1', 'CNOT', 'Rx']) {
      assert.ok(content.includes(gate), `prompt mentions ${gate}`);
    }
  });


  it('builds a Circuit from valid model JSON', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, true);
    assert.ok(result.circuit);
    assert.equal(result.circuit.numQubits, 2);
    assert.ok(result.json);
  });

  it('returns error when Ollama is unavailable', async () => {
    mockFetch(new Error('connection refused'));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes('Ollama unavailable'));
    assert.equal(result.json, undefined);
  });

  it('returns error when model output is not JSON', async () => {
    mockFetch(okResponse('not json at all'));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes('Could not extract JSON'));
    assert.equal(result.json, 'not json at all');
  });

  it('returns error when circuit JSON fails validation', async () => {
    const bad = { ...bellJson, numQubits: 0 };
    mockFetch(okResponse(JSON.stringify(bad)));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes('failed validation'));
    assert.ok(result.json);
  });

  it('extracts JSON wrapped in markdown code fences', async () => {
    mockFetch(okResponse('```json\n' + JSON.stringify(bellJson) + '\n```'));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, true);
    assert.equal(result.circuit.numQubits, 2);
  });

  it('extracts the first complete JSON object from prose-wrapped output', async () => {
    const prose =
      'Here is the circuit:\n' +
      JSON.stringify(bellJson) +
      '\nThat should create a Bell state.';
    mockFetch(okResponse(prose));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, true);
    assert.equal(result.circuit.numQubits, 2);
  });

  it('returns the first of multiple JSON objects, not the last', async () => {
    const first = { ...bellJson, numQubits: 2 };
    const second = { ...bellJson, numQubits: 3 };
    const multi = 'Object one: ' + JSON.stringify(first) + ' Object two: ' + JSON.stringify(second);
    mockFetch(okResponse(multi));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, true);
    assert.equal(result.circuit.numQubits, 2);
  });

  it('rejects unbalanced braces in model output', async () => {
    mockFetch(okResponse('{ "format": "simqc-circuit"'));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes('Could not extract JSON'));
    assert.ok(result.error.includes('unbalanced braces'));
  });

  it('rejects output with no JSON object at all', async () => {
    mockFetch(okResponse('just prose, no braces here'));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes('Could not extract JSON'));
    assert.ok(result.error.includes('no JSON object found'));
  });

  it('rejects empty prompt', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const result = await AIBuilder.build('', 2);
    assert.equal(result.ok, false);
    assert.equal(result.error, 'prompt must be a non-empty string');
  });

  it('rejects invalid numQubits', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const result = await AIBuilder.build('Bell state', 0);
    assert.equal(result.ok, false);
    assert.equal(result.error, 'numQubits must be a positive integer');
  });

  it('passes options.model to Ollama', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    await AIBuilder.build('Bell state', 2, { model: 'qwen2.5-coder:7b' });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.model, 'qwen2.5-coder:7b');
    assert.equal(body.stream, false);
    assert.equal(body.options.num_ctx, 4096);
  });

  it('passes options.num_ctx to Ollama', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    await AIBuilder.build('Bell state', 2, { num_ctx: 8192 });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.options.num_ctx, 8192);
  });

  it('round-trips: built circuit equals the expected Circuit', async () => {
    mockFetch(okResponse(JSON.stringify(bellJson)));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, true);
    const expected = Serializer.fromJson(JSON.stringify(bellJson));
    assert.ok(result.circuit.isEqualTo(expected));
    assert.deepEqual(JSON.parse(result.json), bellJson);
  });

  it('rejects an unknown gate id in model output', async () => {
    const bad = { ...bellJson, columns: [[{ gate: 'Bogus', target: 0 }]] };
    mockFetch(okResponse(JSON.stringify(bad)));
    const result = await AIBuilder.build('anything', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /unknown gate 'Bogus'/);
  });

  it('rejects an out-of-range target in model output', async () => {
    const bad = { ...bellJson, columns: [[{ gate: 'H', target: 7 }]] };
    mockFetch(okResponse(JSON.stringify(bad)));
    const result = await AIBuilder.build('anything', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /row 7 is out of range/);
  });

  it('rejects model output whose numQubits differs from the request', async () => {
    const wrong = { ...bellJson, numQubits: 3 };
    mockFetch(okResponse(JSON.stringify(wrong)));
    const result = await AIBuilder.build('Bell state on 2 qubits', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /3 qubit rows, expected 2/);
  });

  // P2 #7: max-qubit guard at the builder layer
  it('rejects numQubits above HARD_CLI_CAP without calling Ollama', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    const result = await AIBuilder.build('Bell state', HARD_CLI_CAP + 1);
    assert.equal(result.ok, false);
    assert.ok(result.error.includes(`exceeds builder max-qubit limit of ${HARD_CLI_CAP}`));
    assert.equal(fetchMock.callArgs(), null, 'fetch must not be called when numQubits exceeds the limit');
  });

  it('accepts numQubits equal to HARD_CLI_CAP', async () => {
    const bell3 = { ...bellJson, numQubits: HARD_CLI_CAP };
    mockFetch(okResponse(JSON.stringify(bell3)));
    const result = await AIBuilder.build('Bell state', HARD_CLI_CAP);
    assert.equal(result.ok, true);
    assert.equal(result.circuit.numQubits, HARD_CLI_CAP);
  });

  // P2 #6: streaming mode forwards stream: true to Ollama
  it('forwards stream: true to Ollama when options.stream is set', async () => {
    const fetchMock = mockFetch(okResponse(JSON.stringify(bellJson)));
    await AIBuilder.build('Bell state', 2, { stream: true });
    const body = JSON.parse(fetchMock.callArgs().init.body);
    assert.equal(body.stream, true);
  });
});

describe('AIBuilder network failure handling', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function scriptedFetch(steps) {
    const state = { calls: 0 };
    globalThis.fetch = async (input) => {
      // Health check endpoint: /api/tags
      if (typeof input === 'string' && input.includes('/api/tags')) {
        return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const step = steps[Math.min(state.calls, steps.length - 1)];
      state.calls += 1;
      if (step instanceof Error) throw step;
      return step();
    };
    return state;
  }

  it('retries network TypeErrors and succeeds on a later attempt', async () => {
    const state = scriptedFetch([
      new TypeError('fetch failed'),
      new TypeError('fetch failed'),
      () => okResponse(JSON.stringify(bellJson)),
    ]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, true);
    assert.equal(state.calls, 3);
  });

  it('uses the documented default of 3 attempts on persistent TypeError', async () => {
    const state = scriptedFetch([new TypeError('fetch failed')]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /Ollama unavailable after retries: fetch failed/);
    // primary model (3 retries) + fallback model (3 retries) = 6 chat calls
    assert.equal(state.calls, 6);
  });

  it('honours options.retries', async () => {
    const state = scriptedFetch([new TypeError('fetch failed')]);
    await AIBuilder.build('Bell', 2, { retries: 5 });
    // 2 models x 5 retries = 10 chat calls
    assert.equal(state.calls, 10);
    const single = scriptedFetch([new TypeError('fetch failed')]);
    await AIBuilder.build('Bell', 2, { retries: 1 });
    // 2 models x 1 retry = 2 chat calls
    assert.equal(single.calls, 2);
  });

  it('does not retry non-network errors', async () => {
    const state = scriptedFetch([new Error('boom')]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    // primary model (1 call, non-network break) + fallback model (1 call) = 2
    assert.equal(state.calls, 2);
  });

  it('reports HTTP 500 without retrying', async () => {
    const state = scriptedFetch([() => new Response('oops', { status: 500 })]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    // primary model + fallback model, each 1 call = 2
    assert.match(result.error, /Ollama HTTP 500/);
    assert.equal(state.calls, 2);
  });

  it('reports a malformed (non-JSON) HTTP body', async () => {
    scriptedFetch([() => new Response('<html>not json</html>', { status: 200 })]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /Ollama unavailable after retries/);
  });

  it('reports a well-formed body missing message.content', async () => {
    scriptedFetch([() => new Response(JSON.stringify({ message: {} }), { status: 200 })]);
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /malformed response/);
  });

  it('reports a timeout/abort without retrying and passes a signal to fetch', async () => {
    let signalSeen;
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
      // Health check endpoint: /api/tags
      if (typeof _url === 'string' && _url.includes('/api/tags')) {
        return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      calls += 1;
      signalSeen = init.signal;
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };
    const result = await AIBuilder.build('Bell', 2);
    assert.equal(result.ok, false);
    assert.match(result.error, /Ollama unavailable after retries:/);
    // primary model (1 aborted call) + fallback model (1 aborted call) = 2
    assert.equal(calls, 2);
    assert.ok(signalSeen instanceof AbortSignal);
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
  it('builds via an openai provider and skips the fallback model', async () => {
    const m = mockOpenAI(() => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(bellJson) } }] }), { status: 200 }));
    const result = await AIBuilder.build('bell', 2, { provider: openaiProvider, model: 'gpt-a' });
    assert.equal(result.ok, true);
    assert.equal(m.calls[0].input, 'https://api.example.com/v1/chat/completions');
    assert.equal(m.calls[0].init.headers.Authorization, 'Bearer sk-test');
  });
  it('openai chat failure tries only the requested model', async () => {
    const m = mockOpenAI(() => new Response('', { status: 500 }));
    const result = await AIBuilder.build('bell', 2, { provider: openaiProvider, model: 'gpt-a', retries: 1 });
    assert.equal(result.ok, false);
    assert.equal(m.chatCalls(), 1);
  });
  it('openai health failure names the base URL', async () => {
    globalThis.fetch = async () => { throw new Error('refused'); };
    const result = await AIBuilder.build('bell', 2, { provider: openaiProvider });
    assert.equal(result.ok, false);
    assert.match(result.error, /Is https:\/\/api\.example\.com\/v1 reachable\?/);
  });
});
