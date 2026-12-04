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

const alphaOf = (calls) => calls.filter((c) => c[0] === 'set' && c[1] === 'globalAlpha').map((c) => c[2]);

test('empty or omitted trail leaves the call list unchanged', () => {
  const base = { size: 200, vector: { x: 0, y: 0, z: 1 } };
  const a = recorder(); paintBlochSphere(a, base);
  const b = recorder(); paintBlochSphere(b, { ...base, trail: [] });
  strictEqual(JSON.stringify(b.calls), JSON.stringify(a.calls));
});

test('trail paints newer segments more opaque, before the arrow, with alpha reset', () => {
  const ctx = recorder();
  const trail = [
    { points: [{ x: 1, y: 0, z: 0 }, { x: 0.8, y: 0, z: 0.6 }], age: 1 },
    { points: [{ x: 0.8, y: 0, z: 0.6 }, { x: 0, y: 0, z: 1 }], age: 0 },
  ];
  paintBlochSphere(ctx, { size: 200, vector: { x: 0, y: 0, z: 1 }, trail });
  const start = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 2);
  const arrow = ctx.calls.findIndex((c) => c[0] === 'set' && c[1] === 'lineWidth' && c[2] === 3);
  ok(start > 0 && start < arrow);
  const a = alphaOf(ctx.calls.slice(start, arrow));
  ok(Math.abs(a[0] - trailAlpha(1)) < 1e-9 && Math.abs(a[1] - trailAlpha(0)) < 1e-9 && a[1] > a[0]);
  strictEqual(a[a.length - 1], 1);
  const strokes = ctx.calls.slice(start, arrow).filter((c) => c[0] === 'stroke').length;
  strictEqual(strokes, 2);
  const tip = projectBloch({ x: 0, y: 0, z: 1 }, 100, 100, 72);
  const last = ctx.calls.filter((c) => c[0] === 'arc').pop();
  ok(Math.abs(last[1] - tip.tx) < 1e-9 && Math.abs(last[2] - tip.ty) < 1e-9 && last[3] === 4);
});
