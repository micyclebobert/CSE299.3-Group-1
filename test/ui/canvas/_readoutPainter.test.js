import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { paintReadout } from '../../../src/ui/canvas/_readoutPainter.js';

function recorder() {
  const calls = [];
  return new Proxy({}, { get: (_, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])), set: () => true });
}

test('each readout kind paints something and ignores others', () => {
  for (const g of [
    { kind: 'readoutBar', x: 0, y: 0, w: 10, h: 4, frac: 0.5, text: '50%' },
    { kind: 'readoutBloch', cx: 5, cy: 5, r: 4, tipX: 6, tipY: 3, y: 0.5 },
    { kind: 'readoutBadge', cx: 5, cy: 5, r: 4, alpha: 1 },
    { kind: 'readoutPending', x: 1, y: 1, text: '\u2013' },
  ]) {
    const ctx = recorder();
    paintReadout(ctx, g);
    strictEqual(ctx.calls.length > 0, true, g.kind);
  }
  const ctx = recorder();
  paintReadout(ctx, { kind: 'other' });
  strictEqual(ctx.calls.length, 0);
});

test('the y marker is cross-marked for +y (into the screen) and dotted for -y', () => {
  const lines = (y) => { const ctx = recorder(); paintReadout(ctx, { kind: 'readoutBloch', cx: 5, cy: 5, r: 4, tipX: 5, tipY: 5, y }); return ctx.calls.filter((c) => c[0] === 'lineTo').length; };
  strictEqual(lines(1) - lines(-1), 2, 'the cross adds two strokes');
  strictEqual(lines(0.01), lines(0.01));
});
