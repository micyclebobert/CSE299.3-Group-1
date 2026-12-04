import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AIStatus } from '../../../src/ui/panel/AIStatus.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const fakeStatus = (result) => ({ DEFAULT_MODEL: 'd:1', probe: async () => result });
const recording = (result, seen = []) => ({ DEFAULT_MODEL: 'd:1', probe: async (o) => { seen.push(o); return typeof result === 'function' ? result(o) : result; } });

test('absent without a status object', async () => {
  const s = new AIStatus(null);
  strictEqual(s.state, 'absent');
  strictEqual(s.installed, false);
  strictEqual(s.label(), 'AI: not installed');
  strictEqual(await s.refresh(), 'absent');
});

test('refresh goes online and lists models; getModel prefers choice, then default, then first', async () => {
  let changes = 0;
  const s = new AIStatus(fakeStatus({ online: true, models: ['a:1', 'd:1'] }), { storage: store(), onChange: () => { changes += 1; } });
  strictEqual(s.label(), 'AI: not checked');
  strictEqual(await s.refresh(), 'online');
  deepStrictEqual(s.models, ['a:1', 'd:1']);
  strictEqual(s.getModel(), 'd:1');
  s.setModel('a:1');
  strictEqual(s.getModel(), 'a:1');
  strictEqual(s.label(), 'AI: online (a:1)');
  strictEqual(s.ready, true);
  s.setModel('gone:9');
  strictEqual(s.getModel(), 'd:1');
  strictEqual(changes >= 3, true);
  const t = new AIStatus(fakeStatus({ online: true, models: ['x:2'] }));
  await t.refresh();
  strictEqual(t.getModel(), 'x:2');
});

test('offline and failing probes fall back to the default model', async () => {
  const off = new AIStatus(fakeStatus({ online: false, models: [] }));
  await off.refresh();
  strictEqual(off.label(), 'AI: offline');
  strictEqual(off.getModel(), 'd:1');
  const bad = new AIStatus({ probe: async () => { throw new Error('x'); } });
  strictEqual(await bad.refresh(), 'offline');
  strictEqual(bad.getModel(), 'qwen2.5:3b');
});

test('the choice persists and concurrent refreshes share one probe', async () => {
  const st = store();
  new AIStatus(fakeStatus({ online: true, models: [] }), { storage: st }).setModel('p:1');
  strictEqual(new AIStatus(null, { storage: st }).getModel(), 'p:1');
  const legacy = store();
  legacy.setItem('simqc.ai.model.v1', 'old:1');
  strictEqual(new AIStatus(null, { storage: legacy }).getModel(), 'old:1', 'legacy key seeds Ollama');
  let probes = 0;
  const s = new AIStatus({ probe: async () => { probes += 1; return { online: true, models: [] }; } });
  await Promise.all([s.refresh(), s.refresh()]);
  strictEqual(probes, 1);
});

test('online with no models reads "no models" and is not ready', async () => {
  const s = new AIStatus(fakeStatus({ online: true, models: [] }));
  await s.refresh();
  strictEqual(s.label(), 'AI: no models');
  strictEqual(s.ready, false);
});

test('built-in Ollama provider is listed first and probes with its config', async () => {
  const seen = [];
  const s = new AIStatus(recording({ online: true, models: ['a'] }, seen));
  strictEqual(s.providers[0].id, 'ollama');
  strictEqual(s.provider.kind, 'ollama');
  await s.refresh();
  strictEqual(seen[0].provider.kind, 'ollama');
  strictEqual(seen[0].provider.baseUrl, s.provider.baseUrl);
  strictEqual(s.removeProvider('ollama'), false);
  ok(s.title().includes(s.provider.baseUrl));
});

test('addProvider validates, trims, defaults the name, selects, re-probes and persists', async () => {
  const st = store();
  const seen = [];
  const s = new AIStatus(recording({ online: true, models: ['gpt-x'] }, seen), { storage: st });
  strictEqual(s.addProvider({ name: 'n', baseUrl: '' }).ok, false);
  strictEqual(s.addProvider({ name: 'n', baseUrl: 'not a url' }).ok, false);
  strictEqual(s.addProvider({ name: 'n', baseUrl: 'ftp://h.test' }).ok, false);
  const r = s.addProvider({ name: '  ', baseUrl: ' https://api.example.test/v1/// ', apiKey: ' secret ' });
  strictEqual(r.ok, true);
  strictEqual(s.provider.id, r.id);
  strictEqual(s.provider.baseUrl, 'https://api.example.test/v1');
  strictEqual(s.provider.name, 'api.example.test');
  strictEqual(s.provider.apiKey, 'secret');
  strictEqual(s.models.length, 0, 'models cleared on switch');
  await s.refresh();
  deepStrictEqual(seen.at(-1).provider, { kind: 'openai', baseUrl: 'https://api.example.test/v1', apiKey: 'secret' });
  s.setModel('gpt-x');
  const again = new AIStatus(fakeStatus({ online: true, models: ['gpt-x'] }), { storage: st });
  strictEqual(again.provider.id, r.id);
  strictEqual(again.providers.length, 2);
  await again.refresh();
  strictEqual(again.getModel(), 'gpt-x');
  strictEqual(again.title().includes('api.example.test'), true);
});

test('model choice is per provider; removing the active provider falls back to ollama', async () => {
  const s = new AIStatus(fakeStatus({ online: true, models: ['a', 'b'] }), { storage: store() });
  await s.refresh();
  s.setModel('b');
  const { id } = s.addProvider({ name: 'X', baseUrl: 'http://x.test' });
  await s.refresh();
  strictEqual(s.getModel(), 'a', 'other provider has its own choice');
  strictEqual(s.removeProvider(id), true);
  strictEqual(s.provider.id, 'ollama');
  await s.refresh();
  strictEqual(s.getModel(), 'b');
  strictEqual(s.providers.length, 1);
});

test('a probe result for a provider that is no longer active is ignored', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const s = new AIStatus(recording((o) => (o.provider.kind === 'ollama' ? gate.then(() => ({ online: true, models: ['stale'] })) : { online: true, models: ['fresh'] })));
  const first = s.refresh();
  s.addProvider({ name: 'X', baseUrl: 'http://x.test' });
  release();
  await first;
  await s.refresh();
  deepStrictEqual(s.models, ['fresh']);
});

test('setProvider switches to a known id only', async () => {
  const s = new AIStatus(fakeStatus({ online: false, models: [] }), { storage: store() });
  const { id } = s.addProvider({ name: 'X', baseUrl: 'http://x.test' });
  await s.setProvider('ollama');
  strictEqual(s.provider.id, 'ollama');
  await s.setProvider('nope');
  strictEqual(s.provider.id, 'ollama');
  await s.setProvider(id);
  strictEqual(s.provider.id, id);
});
