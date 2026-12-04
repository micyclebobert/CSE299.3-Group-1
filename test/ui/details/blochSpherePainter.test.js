import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { paintBlochSphere, projectBloch } from '../../../src/ui/details/blochSpherePainter.js';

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
const DEPTH_OFFSET = R * 0.35;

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
