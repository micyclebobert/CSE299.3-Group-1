import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { OLLAMA_PROVIDER, normalizeBaseUrl, buildProvider, readCustomProviders, writeCustomProviders, readActiveId, writeActiveId, readModelChoices, writeModelChoices } from '../../../src/ui/panel/_providerStore.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('normalizeBaseUrl accepts http(s), trims trailing slashes, rejects the rest', () => {
  const good = normalizeBaseUrl('  https://h.test/v1/ ');
  strictEqual(good.ok, true);
  strictEqual(good.url, 'https://h.test/v1');
  strictEqual(good.host, 'h.test');
  for (const bad of ['', 'nope', 'file:///x', 'ftp://h']) strictEqual(normalizeBaseUrl(bad).ok, false, bad);
});

test('buildProvider gives unique ids and a host-based default name', () => {
  const a = buildProvider({ baseUrl: 'http://a.test' }, [OLLAMA_PROVIDER]);
  const b = buildProvider({ baseUrl: 'http://b.test', name: 'B' }, [OLLAMA_PROVIDER, a.provider]);
  ok(a.ok && b.ok);
  ok(a.provider.id !== b.provider.id);
  strictEqual(a.provider.name, 'a.test');
  strictEqual(b.provider.name, 'B');
  strictEqual(buildProvider({ baseUrl: 'x' }, []).ok, false);
});

test('providers, active id and model choices round-trip; junk is dropped', () => {
  const st = store();
  const { provider } = buildProvider({ baseUrl: 'http://a.test', apiKey: 'k' }, []);
  writeCustomProviders(st, [provider, { id: 'ollama', baseUrl: 'http://z.test' }, { id: 'bad', baseUrl: 'ftp://x' }, null]);
  deepStrictEqual(readCustomProviders(st), [provider]);
  strictEqual(readActiveId(st), 'ollama');
  writeActiveId(st, provider.id);
  strictEqual(readActiveId(st), provider.id);
  writeModelChoices(st, { [provider.id]: 'm' });
  deepStrictEqual(readModelChoices(st), { [provider.id]: 'm' });
  st.setItem('simqc.ai.providers.v1', '{not json');
  deepStrictEqual(readCustomProviders(st), []);
  deepStrictEqual(readCustomProviders(null), []);
});
