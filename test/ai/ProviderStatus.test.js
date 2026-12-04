import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ProviderStatus } from '../../src/ai/ProviderStatus.js';

test('probe reports online with the model names the server returns', async () => {
  const names = ['a:1b', 'b:7b'];
  const r = await ProviderStatus.probe({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: names.map((name) => ({ name })) }) }) });
  strictEqual(r.online, true);
  deepStrictEqual(r.models, names);
});

test('probe ignores malformed entries', async () => {
  const r = await ProviderStatus.probe({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: [{ name: 'x' }, {}, null] }) }) });
  deepStrictEqual(r.models, ['x']);
});

test('probe resolves offline on HTTP errors, network errors and missing fetch', async () => {
  const http = await ProviderStatus.probe({ fetchImpl: async () => ({ ok: false, status: 500 }) });
  strictEqual(http.online, false);
  ok(http.error.includes('500'));
  const net = await ProviderStatus.probe({ fetchImpl: async () => { throw new TypeError('refused'); } });
  strictEqual(net.online, false);
  strictEqual(net.error, 'refused');
  strictEqual((await ProviderStatus.probe({ fetchImpl: null })).online, false);
});

test('probe lists openai models with Bearer auth against /models', async () => {
  let seen;
  const r = await ProviderStatus.probe({
    provider: { kind: 'openai', baseUrl: 'https://api.example.com/v1/', apiKey: 'sk-1' },
    fetchImpl: async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ data: [{ id: 'm1' }, { id: 'm2' }] }) }; },
  });
  strictEqual(seen.url, 'https://api.example.com/v1/models');
  strictEqual(seen.init.headers.Authorization, 'Bearer sk-1');
  deepStrictEqual(r, { online: true, models: ['m1', 'm2'] });
});

test('probe defaults to the local Ollama tags endpoint', async () => {
  let url;
  await ProviderStatus.probe({ fetchImpl: async (u) => { url = u; return { ok: true, json: async () => ({}) }; } });
  strictEqual(url, 'http://localhost:11434/api/tags');
});
