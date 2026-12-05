// =============================================================================
// test/ai/_provider.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/_provider.js. Pure functions; no network, no DOM.
// =============================================================================

import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  DEFAULT_PROVIDER,
  normalizeProvider,
  isOpenAI,
  modelsUrl,
  chatUrl,
  authHeaders,
  parseModelList,
  chatBody,
  chatContent,
  parseStreamLine,
} from '../../src/ai/_provider.js';

const oa = { kind: 'openai', baseUrl: 'https://api.example.com/v1/', apiKey: 'sk-test' };

describe('provider normalization', () => {
  it('defaults to local Ollama', () => {
    assert.deepEqual(normalizeProvider(undefined), { kind: 'ollama', baseUrl: 'http://localhost:11434' });
    assert.ok(Object.isFrozen(DEFAULT_PROVIDER));
    assert.equal(isOpenAI(undefined), false);
  });
  it('strips trailing slashes and drops empty apiKey', () => {
    assert.deepEqual(normalizeProvider(oa), { kind: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test' });
    assert.equal('apiKey' in normalizeProvider({ kind: 'openai', baseUrl: 'http://x', apiKey: '' }), false);
  });
});

describe('provider endpoints', () => {
  it('builds ollama urls', () => {
    assert.equal(modelsUrl(), 'http://localhost:11434/api/tags');
    assert.equal(chatUrl({ kind: 'ollama', baseUrl: 'http://h:1//' }), 'http://h:1/api/chat');
  });
  it('builds openai urls', () => {
    assert.equal(modelsUrl(oa), 'https://api.example.com/v1/models');
    assert.equal(chatUrl(oa), 'https://api.example.com/v1/chat/completions');
  });
  it('sends Authorization only with a non-empty apiKey', () => {
    assert.deepEqual(authHeaders(oa), { Authorization: 'Bearer sk-test' });
    assert.deepEqual(authHeaders({ kind: 'openai', baseUrl: 'http://x' }), {});
    assert.deepEqual(authHeaders(), {});
  });
});

describe('provider payloads', () => {
  it('parses model lists per kind', () => {
    assert.deepEqual(parseModelList(undefined, { models: [{ name: 'a' }, {}, null] }), ['a']);
    assert.deepEqual(parseModelList(oa, { data: [{ id: 'gpt-x' }, { id: '' }, null] }), ['gpt-x']);
    assert.deepEqual(parseModelList(oa, { models: [{ name: 'a' }] }), []);
    assert.deepEqual(parseModelList(oa, null), []);
  });
  it('chatBody includes num_ctx only for ollama', () => {
    const o = chatBody(undefined, 'm', 'hi', true, 2048);
    assert.deepEqual(o, { model: 'm', messages: [{ role: 'user', content: 'hi' }], stream: true, options: { num_ctx: 2048 } });
    const a = chatBody(oa, 'm', 'hi', false, 2048);
    assert.deepEqual(a, { model: 'm', messages: [{ role: 'user', content: 'hi' }], stream: false });
  });
  it('chatBody adds system message, sampling and JSON mode per kind', () => {
    const ex = { system: 'sys', temperature: 0.1, seed: 7, json: true };
    const o = chatBody(undefined, 'm', 'hi', false, 2048, ex);
    assert.deepEqual(o.messages, [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    assert.deepEqual(o.options, { num_ctx: 2048, temperature: 0.1, seed: 7 });
    assert.equal(o.format, 'json');
    const a = chatBody(oa, 'm', 'hi', false, 2048, ex);
    assert.equal(a.temperature, 0.1);
    assert.equal(a.seed, 7);
    assert.deepEqual(a.response_format, { type: 'json_object' });
    assert.equal(a.options, undefined);
  });
  it('chatContent extracts per kind and returns null when malformed', () => {
    assert.equal(chatContent(undefined, { message: { content: 'x' } }), 'x');
    assert.equal(chatContent(oa, { choices: [{ message: { content: 'y' } }] }), 'y');
    assert.equal(chatContent(oa, { message: { content: 'x' } }), null);
    assert.equal(chatContent(oa, { choices: [] }), null);
  });
});

describe('parseStreamLine', () => {
  it('handles ollama NDJSON', () => {
    assert.deepEqual(parseStreamLine(undefined, '{"message":{"content":"a"}}'), { done: false, chunk: 'a' });
    assert.deepEqual(parseStreamLine(undefined, '{"done":true}'), { done: true, chunk: null });
    assert.equal(parseStreamLine(undefined, '  '), null);
    assert.equal(parseStreamLine(undefined, 'garbage'), null);
    assert.throws(() => parseStreamLine(undefined, '{"error":"boom"}'), /Ollama stream error: boom/);
  });
  it('handles openai SSE', () => {
    assert.deepEqual(parseStreamLine(oa, 'data: {"choices":[{"delta":{"content":"hi"}}]}'), { done: false, chunk: 'hi' });
    assert.deepEqual(parseStreamLine(oa, 'data: {"choices":[{"delta":{"role":"assistant"}}]}'), { done: false, chunk: null });
    assert.deepEqual(parseStreamLine(oa, 'data: [DONE]'), { done: true, chunk: null });
    assert.equal(parseStreamLine(oa, ''), null);
    assert.equal(parseStreamLine(oa, ': keep-alive'), null);
    assert.throws(() => parseStreamLine(oa, 'data: {"error":{"message":"bad"}}'), /stream error/);
  });
});
