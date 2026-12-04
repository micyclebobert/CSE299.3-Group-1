import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { rotateBloch, dragView, greatCircle, POLES, DEFAULT_VIEW, MAX_PITCH } from '../../../src/ui/panel/blochProjection.js';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('an unrotated view maps x right, z up and y toward the viewer', () => {
  const v = { yaw: 0, pitch: 0 };
  const x = rotateBloch({ x: 1, y: 0, z: 0 }, v);
  const z = rotateBloch({ x: 0, y: 0, z: 1 }, v);
  const y = rotateBloch({ x: 0, y: 1, z: 0 }, v);
  ok(near(x.sx, 1) && near(x.sy, 0));
  ok(near(z.sy, 1) && near(z.sx, 0));
  ok(near(y.depth, 1));
});

test('rotation preserves length for any view', () => {
  for (const view of [DEFAULT_VIEW, { yaw: 2, pitch: -1 }, { yaw: -3, pitch: 1.4 }]) {
    const r = rotateBloch({ x: 0.3, y: -0.5, z: 0.6 }, view);
    ok(near(Math.hypot(r.sx, r.sy, r.depth), Math.hypot(0.3, 0.5, 0.6)));
  }
});

test('dragging turns yaw freely and clamps pitch', () => {
  const next = dragView({ yaw: 0, pitch: 0 }, 100, 50);
  ok(next.yaw > 0 && next.pitch > 0);
  strictEqual(dragView({ yaw: 0, pitch: 0 }, 0, 1e6).pitch, MAX_PITCH);
  strictEqual(dragView({ yaw: 0, pitch: 0 }, 0, -1e6).pitch, -MAX_PITCH);
  strictEqual(dragView({ yaw: 1, pitch: 0.2 }, 0, 0).yaw, 1);
});

test('great circles are closed unit circles normal to their axis', () => {
  for (const axis of ['x', 'y', 'z']) {
    const pts = greatCircle(axis, 24);
    strictEqual(pts.length, 25);
    ok(pts.every((p) => near(Math.hypot(p.x, p.y, p.z), 1) && near(p[axis], 0)));
    ok(near(pts[0].x, pts[24].x) && near(pts[0].y, pts[24].y) && near(pts[0].z, pts[24].z));
  }
});

test('the six labelled poles are present', () => {
  strictEqual(POLES.map((p) => p.label).join(' '), '|0⟩ |1⟩ |+⟩ |−⟩ |i⟩ |−i⟩');
});
