import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { AIStatus } from '../../../src/ui/panel/AIStatus.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const ollama = (result) => ({ DEFAULT_MODEL: 'd:1', probe: async () => result });

test('absent without an ollama object', async () => {
  const s = new AIStatus(null);
  strictEqual(s.state, 'absent');
  strictEqual(s.installed, false);
  strictEqual(s.label(), 'AI: not installed');
  strictEqual(await s.refresh(), 'absent');
});

test('refresh goes online and lists models; getModel prefers choice, then default, then first', async () => {
  let changes = 0;
  const s = new AIStatus(ollama({ online: true, models: ['a:1', 'd:1'] }), { storage: store(), onChange: () => { changes += 1; } });
  strictEqual(s.label(), 'AI: not checked');
  strictEqual(await s.refresh(), 'online');
  deepStrictEqual(s.models, ['a:1', 'd:1']);
  strictEqual(s.getModel(), 'd:1');
  s.setModel('a:1');
  strictEqual(s.getModel(), 'a:1');
  strictEqual(s.label(), 'AI: online (a:1)');
  s.setModel('gone:9');
  strictEqual(s.getModel(), 'd:1');
  strictEqual(changes >= 3, true);
  const t = new AIStatus(ollama({ online: true, models: ['x:2'] }));
  await t.refresh();
  strictEqual(t.getModel(), 'x:2');
});

test('offline and failing probes fall back to the default model', async () => {
  const off = new AIStatus(ollama({ online: false, models: [] }));
  await off.refresh();
  strictEqual(off.label(), 'AI: offline');
  strictEqual(off.getModel(), 'd:1');
  const bad = new AIStatus({ probe: async () => { throw new Error('x'); } });
  strictEqual(await bad.refresh(), 'offline');
  strictEqual(bad.getModel(), 'qwen2.5:3b');
});

test('the choice persists and concurrent refreshes share one probe', async () => {
  const st = store();
  new AIStatus(ollama({ online: true, models: [] }), { storage: st }).setModel('p:1');
  strictEqual(new AIStatus(null, { storage: st }).getModel(), 'p:1');
  let probes = 0;
  const s = new AIStatus({ probe: async () => { probes += 1; return { online: true, models: [] }; } });
  await Promise.all([s.refresh(), s.refresh()]);
  strictEqual(probes, 1);
});
