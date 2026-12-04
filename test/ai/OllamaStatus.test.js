import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { OllamaStatus } from '../../src/ai/OllamaStatus.js';

test('probe reports online with the model names the server returns', async () => {
  const names = ['a:1b', 'b:7b'];
  const r = await OllamaStatus.probe({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: names.map((name) => ({ name })) }) }) });
  strictEqual(r.online, true);
  deepStrictEqual(r.models, names);
});

test('probe ignores malformed entries', async () => {
  const r = await OllamaStatus.probe({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: [{ name: 'x' }, {}, null] }) }) });
  deepStrictEqual(r.models, ['x']);
});

test('probe resolves offline on HTTP errors, network errors and missing fetch', async () => {
  const http = await OllamaStatus.probe({ fetchImpl: async () => ({ ok: false, status: 500 }) });
  strictEqual(http.online, false);
  ok(http.error.includes('500'));
  const net = await OllamaStatus.probe({ fetchImpl: async () => { throw new TypeError('refused'); } });
  strictEqual(net.online, false);
  strictEqual(net.error, 'refused');
  strictEqual((await OllamaStatus.probe({ fetchImpl: null })).online, false);
});
