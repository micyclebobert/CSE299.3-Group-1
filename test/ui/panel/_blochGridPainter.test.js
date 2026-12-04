import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { paintBlochGrid } from '../../../src/ui/panel/_blochGridPainter.js';
import { rotateBloch } from '../../../src/ui/panel/_blochProjection.js';
import { trailAlpha } from '../../../src/ui/panel/blochTrail.js';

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

const VIEW0 = { yaw: 0, pitch: 0 };
const alphaOf = (calls) => calls.filter((c) => c[0] === 'set' && c[1] === 'globalAlpha').map((c) => c[2]);
const trailOf = (a, b, age) => ({ points: [a, b], age });

test('an empty or omitted trail leaves the call list unchanged', () => {
  const base = { size: 160, vector: { x: 0, y: 0, z: 1 }, entropy: 0.2, view: VIEW0 };
  const a = recorder(); paintBlochGrid(a, base);
  const b = recorder(); paintBlochGrid(b, { ...base, trail: [] });
  strictEqual(JSON.stringify(b.calls), JSON.stringify(a.calls));
});

test('trail strokes precede the arrow, newer segments are more opaque, arrow tip stays the last arc', () => {
  const ctx = recorder();
  const trail = [
    trailOf({ x: 1, y: 0, z: 0 }, { x: 0.8, y: 0, z: 0.6 }, 1),
    trailOf({ x: 0.8, y: 0, z: 0.6 }, { x: 0, y: 0, z: 1 }, 0),
  ];
  paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail });
  const widthIdx = ctx.calls.reduce((n, c, i) => (c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3 ? i : n), -1);
  const trailIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  ok(trailIdx > 0 && trailIdx < widthIdx);
  const trailAlphas = alphaOf(ctx.calls.slice(trailIdx, widthIdx)).filter((x) => x < 1);
  ok(trailAlphas.length >= 2);
  ok(Math.abs(trailAlphas[0] - trailAlpha(1)) < 1e-9, 'older first');
  ok(Math.abs(trailAlphas[trailAlphas.length - 1] - trailAlpha(0)) < 1e-9, 'newer last');
  ok(trailAlphas[trailAlphas.length - 1] > trailAlphas[0]);
  const before = alphaOf(ctx.calls.slice(0, widthIdx));
  strictEqual(before[before.length - 1], 1, 'alpha reset before arrow');
  const last = ctx.calls.filter((c) => c[0] === 'arc').pop();
  const tip = rotateBloch({ x: 0, y: 0, z: 1 }, VIEW0);
  ok(Math.abs(last[1] - (80 + tip.sx * 54.4)) < 1e-9 && last[3] === 4);
});

test('trail pieces on the back half are dimmed', () => {
  const front = { x: 0, y: -1, z: 0 };
  const back = { x: 0, y: 1, z: 0 };
  ok(rotateBloch(back, VIEW0).depth < 0 && rotateBloch(front, VIEW0).depth > 0);
  const run = (p, q) => {
    const ctx = recorder();
    paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail: [trailOf(p, q, 0)] });
    const i = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
    return alphaOf(ctx.calls.slice(i))[0];
  };
  const f = run(front, { x: 0, y: -0.9, z: 0.1 });
  const b = run(back, { x: 0, y: 0.9, z: 0.1 });
  ok(Math.abs(b - f * 0.4) < 1e-9);
});
