import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { paintBlochSphere, projectBloch } from '../../../src/ui/details/_blochSpherePainter.js';
import { trailAlpha } from '../../../src/ui/panel/blochTrail.js';

function recorder() {
  const calls = [];
  return new Proxy({ calls }, {
    get(t, k) { return k === 'calls' ? calls : (...a) => { calls.push([k, ...a]); }; },
    set(t, k, v) { calls.push(['set', k, v]); return true; },
  });
}

test('paints the six pole labels and an arrow ending at the projected vector', () => {
  const ctx = recorder();
  const vector = { x: 0.5, y: 0.2, z: -0.7 };
  paintBlochSphere(ctx, { size: 200, vector, entropy: 0 });
  const labels = ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
  strictEqual(labels.length, 6);
  ok(labels.includes('|0⟩') && labels.includes('|−i⟩'));
  const { tx, ty } = projectBloch(vector, 100, 100, 72);
  const dot = ctx.calls.filter((c) => c[0] === 'arc').pop();
  strictEqual(dot[1], tx);
  strictEqual(dot[2], ty);
  strictEqual(ctx.calls[0][0], 'clearRect');
});

const CX = 130;
const CY = 130;
const R = 100;

test('bloch projection puts |i> above centre (far side) and |-i> below, symmetrically', () => {
  const i = projectBloch({ x: 0, y: 1, z: 0 }, CX, CY, R);
  const negI = projectBloch({ x: 0, y: -1, z: 0 }, CX, CY, R);
  strictEqual(i.tx, CX);
  ok(i.ty < CY, '|i> is into the screen (up), right-handed');
  ok(Math.abs((i.ty - CY) + (negI.ty - CY)) < 1e-9, 'opposite y mirrors through the centre');
});

test('bloch projection keeps every unit vector inside the sphere outline', () => {
  for (let a = 0; a < 360; a += 7) {
    for (let b = -90; b <= 90; b += 11) {
      const ra = (a * Math.PI) / 180;
      const rb = (b * Math.PI) / 180;
      const v = { x: Math.cos(rb) * Math.cos(ra), y: Math.cos(rb) * Math.sin(ra), z: Math.sin(rb) };
      const { tx, ty } = projectBloch(v, CX, CY, R);
      ok(Math.hypot(tx - CX, ty - CY) <= R + 1e-9, `(${a},${b}) projects outside the outline`);
    }
  }
});

test('bloch projection still maps x and z for cardinal states', () => {
  const plusX = projectBloch({ x: 1, y: 0, z: 0 }, CX, CY, R);
  strictEqual(plusX.tx - CX, R, '+x maps to full radius horizontally');
  const plusZ = projectBloch({ x: 0, y: 0, z: 1 }, CX, CY, R);
  ok(plusZ.ty < CY && Math.abs(CY - plusZ.ty) <= R, '+z maps up, within the outline');
  const minusZ = projectBloch({ x: 0, y: 0, z: -1 }, CX, CY, R);
  ok(minusZ.ty > CY && Math.abs(minusZ.ty - CY) <= R, '-z maps down, within the outline');
});

test('empty or omitted trail leaves the call list unchanged', () => {
  const base = { size: 200, vector: { x: 0, y: 0, z: 1 } };
  const a = recorder(); paintBlochSphere(a, base);
  const b = recorder(); paintBlochSphere(b, { ...base, trail: [] });
  strictEqual(JSON.stringify(b.calls), JSON.stringify(a.calls));
});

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

test('trail paints newer pairs more opaque, before the arrow, with alpha reset', () => {
  const ctx = recorder();
  const trail = [
    { points: [{ x: 1, y: 0, z: 0 }, { x: 0.8, y: 0, z: 0.6 }] },
    { points: [{ x: 0.8, y: 0, z: 0.6 }, { x: 0, y: 0, z: 1 }] },
  ];
  paintBlochSphere(ctx, { size: 200, vector: { x: 0, y: 0, z: 1 }, trail });
  const start = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const arrow = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  ok(start > 0 && start < arrow);
  const a = strokeAlphas(ctx.calls.slice(start, arrow));
  strictEqual(a.length, 2, 'one stroke per point pair');
  ok(Math.abs(a[0] - trailAlpha(0.5)) < 1e-9, 'oldest pair at position 1/2');
  ok(Math.abs(a[1] - trailAlpha(1)) < 1e-9, 'newest pair at the arrow tip');
  ok(a[1] > a[0]);
  const arrowAlphas = strokeAlphas(ctx.calls.slice(arrow));
  strictEqual(arrowAlphas[0], 1, 'arrow drawn at globalAlpha 1');
  const tip = projectBloch({ x: 0, y: 0, z: 1 }, 100, 100, 72);
  const last = ctx.calls.filter((c) => c[0] === 'arc').pop();
  ok(Math.abs(last[1] - tip.tx) < 1e-9 && Math.abs(last[2] - tip.ty) < 1e-9 && last[3] === 4);
});

test('oldest trail line is much fainter than the newest (ratio > 3)', () => {
  const ctx = recorder();
  const trail = [];
  for (let k = 0; k < 8; k += 1) trail.push({ points: [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }] });
  paintBlochSphere(ctx, { size: 200, vector: { x: 0, y: 0, z: 1 }, trail });
  const start = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const arrow = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  const a = strokeAlphas(ctx.calls.slice(start, arrow));
  strictEqual(a.length, 8);
  ok(a[7] / a[0] > 3, `ratio ${a[7] / a[0]}`);
});

test('a multi-point segment fades smoothly: pair alphas strictly increase along the arc', () => {
  const ctx = recorder();
  const pts = [
    { x: 1, y: 0, z: 0 },
    { x: 0.8, y: 0, z: 0.6 },
    { x: 0.6, y: 0, z: 0.8 },
    { x: 0, y: 0, z: 1 },
  ];
  paintBlochSphere(ctx, { size: 200, vector: { x: 0, y: 0, z: 1 }, trail: [{ points: pts }] });
  const start = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const arrow = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  const a = strokeAlphas(ctx.calls.slice(start, arrow));
  strictEqual(a.length, 3);
  ok(a[0] < a[1] && a[1] < a[2], `not strictly increasing: ${a}`);
  ok(Math.abs(a[2] - trailAlpha(1)) < 1e-9, 'last pair reaches trailAlpha(1)');
});
