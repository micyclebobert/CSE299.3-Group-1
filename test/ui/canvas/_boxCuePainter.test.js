import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { paintBoxCue } from '../../../src/ui/canvas/_boxCuePainter.js';

function fakeCtx() {
  const calls = [];
  return new Proxy({ calls }, {
    get: (t, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])),
    set: () => true,
  });
}
const base = { x: 10, y: 20, w: 200, h: 50, stroke: '#fff', badgeColor: '#aaa' };

test('expanded box draws one dashed separator per boundary and a badge', () => {
  const ctx = fakeCtx();
  paintBoxCue(ctx, { ...base, stepSeparators: [70, 130], badge: 'X' });
  strictEqual(ctx.calls.filter((c) => c[0] === 'stroke').length, 2);
  ok(ctx.calls.some((c) => c[0] === 'setLineDash'));
  ok(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'X'));
});

test('plain box draws nothing', () => {
  const ctx = fakeCtx();
  paintBoxCue(ctx, { ...base, stepSeparators: [], badge: null });
  strictEqual(ctx.calls.length, 0);
});
