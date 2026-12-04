import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { rotateBloch, dragView, greatCircle, POLES, DEFAULT_VIEW, MAX_PITCH } from '../../../src/ui/panel/_blochProjection.js';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('an unrotated view maps x right, z up and y into the screen', () => {
  const v = { yaw: 0, pitch: 0 };
  const x = rotateBloch({ x: 1, y: 0, z: 0 }, v);
  const z = rotateBloch({ x: 0, y: 0, z: 1 }, v);
  const y = rotateBloch({ x: 0, y: 1, z: 0 }, v);
  ok(near(x.sx, 1) && near(x.sy, 0));
  ok(near(z.sy, 1) && near(z.sx, 0));
  ok(near(y.depth, -1));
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

test('the projection is orientation preserving and |+>, |i> satisfy x cross y = z on screen', () => {
  const ex = { x: 1, y: 0, z: 0 }; const ey = { x: 0, y: 1, z: 0 }; const ez = { x: 0, y: 0, z: 1 };
  for (const view of [{ yaw: 0, pitch: 0 }, DEFAULT_VIEW, { yaw: 2, pitch: -1 }, { yaw: -3, pitch: 1.2 }]) {
    const a = rotateBloch(ex, view); const b = rotateBloch(ey, view); const c = rotateBloch(ez, view);
    const m = [[a.sx, b.sx, c.sx], [a.sy, b.sy, c.sy], [a.depth, b.depth, c.depth]];
    const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
      - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    ok(near(det, 1), `determinant ${det}`);
    // screen-space cross product (right, up, toward viewer) of |+> and |i> equals the |0> position
    const cr = [a.sy * b.depth - a.depth * b.sy, a.depth * b.sx - a.sx * b.depth, a.sx * b.sy - a.sy * b.sx];
    ok(near(cr[0], c.sx) && near(cr[1], c.sy) && near(cr[2], c.depth));
  }
});
