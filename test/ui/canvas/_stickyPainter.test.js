import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { paintStickyBackings } from '../../../src/ui/canvas/_stickyPainter.js';

function recorder() {
  const calls = [];
  const ctx = new Proxy({}, {
    get(_, k) { return k === 'calls' ? calls : (...a) => { calls.push([k, ...a]); }; },
    set(_, k, v) { calls.push(['set', k, v]); return true; },
  });
  return { ctx, calls };
}
const theme = { background: '#000000', border: '#111111', textMuted: '#222222' };
const base = { theme, height: 300, labelX: 40, labelWidth: 64, readoutX: 500, readoutWidth: 156, headerY: 18 };

test('paints only the backings that are asked for', () => {
  const none = recorder();
  paintStickyBackings(none.ctx, { ...base, showLabels: false, showReadouts: false });
  strictEqual(none.calls.filter((c) => c[0] === 'fillRect').length, 0);
  const both = recorder();
  paintStickyBackings(both.ctx, { ...base, showLabels: true, showReadouts: true });
  const rects = both.calls.filter((c) => c[0] === 'fillRect');
  strictEqual(rects.length, 2);
  strictEqual(rects[0][1], 40);
  strictEqual(rects[1][1], 500);
  ok(both.calls.some((c) => c[0] === 'fillText' && /click/.test(c[1])), 'readout caption invites a click');
});
