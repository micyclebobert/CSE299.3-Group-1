import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { paintPlayhead } from '../../../src/ui/canvas/_playheadPainter.js';

function recorder() {
  const calls = [];
  return new Proxy({}, { get: (_, k) => (k === 'calls' ? calls : k === 'measureText' ? (t) => ({ width: t.length * 6 }) : (...a) => calls.push([k, ...a])), set: () => true });
}

test('each playhead, ribbon and breakpoint kind paints something and ignores others', () => {
  for (const g of [
    { kind: 'playheadShade', x: 0, y: 0, w: 10, h: 10, color: '#000', alpha: 0.4 },
    { kind: 'playheadLine', x1: 5, y1: 0, x2: 5, y2: 10, color: '#fff' },
    { kind: 'playheadLabel', x: 5, y: 5, text: 'start', color: '#fff', fill: '#000' },
    { kind: 'breakpointMarker', x: 0, y: 0, w: 6, h: 6, color: '#cc0', ghost: true },
    { kind: 'ribbonBar', x: 0, y: 0, w: 10, h: 3, frac: 0.5 },
    { kind: 'ribbonBloch', cx: 5, cy: 5, r: 4, tipX: 5, tipY: 1 },
  ]) {
    const ctx = recorder();
    paintPlayhead(ctx, g);
    strictEqual(ctx.calls.length > 0, true, g.kind);
  }
  const ctx = recorder();
  paintPlayhead(ctx, { kind: 'other' });
  strictEqual(ctx.calls.length, 0);
});
