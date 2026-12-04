import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { restoreLayout, createLayoutAutosave } from '../../../src/ui/shell/_layoutStore.js';
import { PanelModel, PanelRegion } from '../../../src/ui/shell/_panels.js';

function model() {
  const m = new PanelModel({ viewport: { x: 0, y: 0, w: 1200, h: 800 } });
  m.addRegion(new PanelRegion({ id: 'left', rect: { x: 0, y: 0, w: 260, h: 800 }, zIndex: 0 }));
  m.addRegion(new PanelRegion({ id: 'bottom', rect: { x: 0, y: 660, w: 1200, h: 140 }, zIndex: 0 }));
  return m;
}

function memory() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v); }, m };
}

test('autosave writes only on change and restore reproduces the geometry', () => {
  const storage = memory();
  const a = model();
  const save = createLayoutAutosave(storage, a, 'k');
  strictEqual(save(), true);
  strictEqual(save(), false, 'unchanged layout is not rewritten');
  a.resizeRegion('left', { width: 333 });
  a.toggle('bottom');
  strictEqual(save(), true);

  const b = model();
  strictEqual(restoreLayout(storage, b, 'k'), true);
  strictEqual(b.getRegion('left').rect.w, 333);
  strictEqual(b.getRegion('bottom').visible, a.getRegion('bottom').visible);
});

test('restore tolerates missing, corrupt and throwing storage', () => {
  const m = model();
  strictEqual(restoreLayout(memory(), m, 'k'), false);
  const bad = memory();
  bad.setItem('k', '{nope');
  strictEqual(restoreLayout(bad, m, 'k'), false);
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  strictEqual(restoreLayout(throwing, m, 'k'), false);
  strictEqual(createLayoutAutosave(throwing, m, 'k')(), false);
  ok(m.getRegion('left'));
});

test('restoreLayout reports false for an unusable payload', () => {
  const m = model();
  const storage = memory();
  storage.setItem('k', JSON.stringify({ regions: [null] }));
  strictEqual(restoreLayout(storage, m, 'k'), false);
});
