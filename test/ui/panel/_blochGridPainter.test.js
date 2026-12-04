import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { paintBlochGrid } from '../../../src/ui/panel/_blochGridPainter.js';

function recorder() {
  const calls = [];
  return new Proxy({ calls }, {
    get(t, k) { return k === 'calls' ? calls : (...a) => { calls.push([k, ...a]); }; },
    set(t, k, v) { calls.push(['set', k, v]); return true; },
  });
}

test('every sphere gets three great circles, six pole labels and an arrow', () => {
  const ctx = recorder();
  paintBlochGrid(ctx, { size: 160, vector: { x: 1, y: 0, z: 0 }, entropy: 0.25, view: { yaw: 0, pitch: 0 } });
  strictEqual(ctx.calls.filter((c) => c[0] === 'fillText').length, 6);
  ok(ctx.calls.filter((c) => c[0] === 'lineTo').length >= 3 * 48, 'circle segments');
  ok(ctx.calls.some((c) => c[0] === 'set' && c[1] === 'strokeStyle' && c[2] === 'rgb(108,208,145)'), 'arrow coloured by entropy');
});

test('back-half segments are drawn fainter than front ones', () => {
  const ctx = recorder();
  paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: { yaw: 0.5, pitch: 0.4 } });
  const alphas = new Set(ctx.calls.filter((c) => c[0] === 'set' && c[1] === 'globalAlpha').map((c) => c[2]));
  ok(alphas.has(1) && alphas.has(0.8) && alphas.has(0.3));
});
