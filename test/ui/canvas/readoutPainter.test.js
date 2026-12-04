import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { paintReadout } from '../../../src/ui/canvas/readoutPainter.js';

function recorder() {
  const calls = [];
  return new Proxy({}, { get: (_, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])), set: () => true });
}

test('each readout kind paints something and ignores others', () => {
  for (const g of [
    { kind: 'readoutBar', x: 0, y: 0, w: 10, h: 4, frac: 0.5, text: '50%' },
    { kind: 'readoutBloch', cx: 5, cy: 5, r: 4, tipX: 6, tipY: 3, y: 0.5 },
    { kind: 'readoutBadge', cx: 5, cy: 5, r: 4, alpha: 1 },
  ]) {
    const ctx = recorder();
    paintReadout(ctx, g);
    strictEqual(ctx.calls.length > 0, true, g.kind);
  }
  const ctx = recorder();
  paintReadout(ctx, { kind: 'other' });
  strictEqual(ctx.calls.length, 0);
});
