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
const trailOf = (a, b) => ({ points: [a, b] });
const near = (a, b) => Math.abs(a - b) < 1e-9;

// Alpha in effect at each stroke, in call order.
function strokeAlphas(calls) {
  const out = [];
  let alpha = 1;
  for (const c of calls) {
    if (c[0] === 'set' && c[1] === 'globalAlpha') alpha = c[2];
    if (c[0] === 'stroke') out.push(alpha);
  }
  return out;
}

// Front-half points (y < 0 projects with positive depth at VIEW0).
const F0 = { x: 1, y: -0.5, z: 0 };
const F1 = { x: 0.8, y: -0.5, z: 0.6 };
const F2 = { x: 0.6, y: -0.5, z: 0.8 };
const F3 = { x: 0, y: -0.5, z: 1 };

test('an empty or omitted trail leaves the call list unchanged', () => {
  const base = { size: 160, vector: { x: 0, y: 0, z: 1 }, entropy: 0.2, view: VIEW0 };
  const a = recorder(); paintBlochGrid(a, base);
  const b = recorder(); paintBlochGrid(b, { ...base, trail: [] });
  strictEqual(JSON.stringify(b.calls), JSON.stringify(a.calls));
});

test('trail strokes precede the arrow; the arrow is drawn at globalAlpha 1 after all trail strokes', () => {
  const ctx = recorder();
  const trail = [trailOf(F0, F1), trailOf(F1, F3)];
  paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail });
  const widthIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  const trailIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  ok(trailIdx > 0 && trailIdx < widthIdx);
  const trailStrokes = strokeAlphas(ctx.calls.slice(trailIdx, widthIdx));
  strictEqual(trailStrokes.length, 2, 'one stroke per consecutive point pair');
  ok(near(trailStrokes[0], trailAlpha(0.5)), 'oldest pair sits at position 1/2 of two segments');
  ok(near(trailStrokes[1], trailAlpha(1)), 'newest pair ends at the arrow tip');
  const arrowStrokes = strokeAlphas(ctx.calls.slice(widthIdx));
  ok(arrowStrokes.length >= 1 && arrowStrokes[0] === 1, 'arrow at globalAlpha 1');
  const last = ctx.calls.filter((c) => c[0] === 'arc').pop();
  const tip = rotateBloch({ x: 0, y: 0, z: 1 }, VIEW0);
  ok(Math.abs(last[1] - (80 + tip.sx * 54.4)) < 1e-9 && last[3] === 4);
});

test('a multi-point segment fades smoothly: pair alphas strictly increase along the arc', () => {
  const ctx = recorder();
  paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail: [{ points: [F0, F1, F2, F3] }] });
  const trailIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const widthIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  const a = strokeAlphas(ctx.calls.slice(trailIdx, widthIdx));
  strictEqual(a.length, 3);
  ok(a[0] < a[1] && a[1] < a[2], `not strictly increasing: ${a}`);
  ok(near(a[2], trailAlpha(1)), 'last pair reaches trailAlpha(1)');
});

test('oldest trail line is much fainter than the newest (ratio > 3)', () => {
  const ctx = recorder();
  const trail = [];
  for (let k = 0; k < 8; k += 1) trail.push(trailOf(F0, F3));
  paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail });
  const trailIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const widthIdx = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  const a = strokeAlphas(ctx.calls.slice(trailIdx, widthIdx));
  ok(a[0] > 0 && a[a.length - 1] / a[0] > 3, `ratio ${a[a.length - 1] / a[0]}`);
});

test('trail pieces on the back half are dimmed', () => {
  const front = { x: 0, y: -1, z: 0 };
  const back = { x: 0, y: 1, z: 0 };
  ok(rotateBloch(back, VIEW0).depth < 0 && rotateBloch(front, VIEW0).depth > 0);
  const run = (p, q) => {
    const ctx = recorder();
    paintBlochGrid(ctx, { size: 160, vector: { x: 0, y: 0, z: 1 }, view: VIEW0, trail: [trailOf(p, q)] });
    const i = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
    return strokeAlphas(ctx.calls.slice(i))[0];
  };
  const f = run(front, { x: 0, y: -0.9, z: 0.1 });
  const b = run(back, { x: 0, y: 0.9, z: 0.1 });
  ok(Math.abs(b - f * 0.4) < 1e-9);
});
