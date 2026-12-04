import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import { blochTrail, trailAlpha, trailPosition, TRAIL_SEGMENTS } from '../../../src/ui/panel/blochTrail.js';

const near = (a, b, e = 1e-12) => Math.abs(a - b) < e;
const X_ROT = { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI };
const UP = { x: 0, y: 0, z: 1 };
const DOWN = { x: 0, y: 0, z: -1 };

test('trailAlpha ramps linearly from 0.05 (oldest end) to 0.9 (arrow tip)', () => {
  ok(near(trailAlpha(0), 0.05, 1e-9));
  ok(near(trailAlpha(1), 0.9, 1e-9));
  ok(near(trailAlpha(0.5), 0.475, 1e-9));
});

test('trailAlpha is strictly monotonic increasing over [0, 1]', () => {
  let prev = trailAlpha(0);
  for (let k = 1; k <= 20; k += 1) {
    const cur = trailAlpha(k / 20);
    ok(cur > prev, `not increasing at t=${k / 20}`);
    prev = cur;
  }
});

test('trailAlpha clamps outside [0, 1]', () => {
  ok(near(trailAlpha(-5), trailAlpha(0), 1e-12));
  ok(near(trailAlpha(42), trailAlpha(1), 1e-12));
});

test('trailPosition runs from 0 at the first point to 1 at the last point', () => {
  const count = 3;
  const pointCount = 5;
  ok(near(trailPosition(0, 0, pointCount, count), 0, 1e-12));
  ok(near(trailPosition(count - 1, pointCount - 1, pointCount, count), 1, 1e-12));
});

test('trailPosition: end of segment j equals start of segment j+1', () => {
  const count = 4;
  const pointCount = 6;
  for (let j = 0; j < count - 1; j += 1) {
    const end = trailPosition(j, pointCount - 1, pointCount, count);
    const next = trailPosition(j + 1, 0, pointCount, count);
    ok(near(end, next, 1e-12), `join ${j} -> ${j + 1}`);
  }
});

test('trailPosition is monotonic along a multi-segment trail', () => {
  const count = 5;
  const pointCount = 4;
  let prev = -Infinity;
  for (let j = 0; j < count; j += 1) {
    for (let i = 0; i < pointCount; i += 1) {
      const p = trailPosition(j, i, pointCount, count);
      ok(p >= prev, `decreased at segment ${j} point ${i}`);
      prev = p;
    }
  }
});

test('trailPosition treats a one-point segment as its end (position 1 within its share)', () => {
  ok(near(trailPosition(2, 0, 1, 4), 0.75, 1e-12));
  ok(near(trailPosition(0, 0, 1, 0), 1, 1e-12));
});

test('step 0 or invalid step gives no segments', () => {
  const vectorAt = () => UP;
  deepStrictEqual(blochTrail({ step: 0, vectorAt, rotationAt: () => null }), []);
  deepStrictEqual(blochTrail({ step: -1, vectorAt, rotationAt: () => null }), []);
  deepStrictEqual(blochTrail({ step: 1.5, vectorAt, rotationAt: () => null }), []);
});

test('a single X step is an arc through -y', () => {
  const vectorAt = (s) => (s === 0 ? UP : DOWN);
  const trail = blochTrail({ step: 1, vectorAt, rotationAt: () => X_ROT, arcSteps: 24 });
  strictEqual(trail.length, 1);
  strictEqual(trail[0].age, 0);
  const pts = trail[0].points;
  strictEqual(pts.length, 25);
  ok(near(pts[0].z, 1));
  ok(near(pts[24].z, -1, 1e-9));
  ok(near(pts[12].y, -1, 1e-9) && near(pts[12].z, 0, 1e-9));
});

test('an unexplained change is a two-point chord', () => {
  const vectorAt = (s) => (s === 0 ? UP : { x: 0, y: 0, z: 0 });
  const trail = blochTrail({ step: 1, vectorAt, rotationAt: () => X_ROT });
  strictEqual(trail[0].points.length, 2);
  deepStrictEqual(trail[0].points, [UP, { x: 0, y: 0, z: 0 }]);
  const none = blochTrail({ step: 1, vectorAt: (s) => (s ? DOWN : UP), rotationAt: () => null });
  strictEqual(none[0].points.length, 2);
});

test('no-motion steps are skipped and not counted; ages run newest=0, oldest first', () => {
  const vecs = [UP, DOWN, DOWN, UP];
  const trail = blochTrail({ step: 3, vectorAt: (s) => vecs[s], rotationAt: () => X_ROT, arcSteps: 4 });
  strictEqual(trail.length, 2);
  deepStrictEqual(trail.map((t) => t.age), [1, 0]);
  ok(near(trail[0].points[0].z, 1));
  ok(near(trail[1].points[0].z, -1));
});

test('maxSegments caps the count and keeps the newest', () => {
  const vectorAt = (s) => (s % 2 === 0 ? UP : DOWN);
  const trail = blochTrail({ step: 20, vectorAt, rotationAt: () => X_ROT, maxSegments: 3 });
  strictEqual(trail.length, 3);
  deepStrictEqual(trail.map((t) => t.age), [2, 1, 0]);
  strictEqual(blochTrail({ step: 20, vectorAt, rotationAt: () => X_ROT }).length, TRAIL_SEGMENTS);
});

test('a null vector stops the walk', () => {
  const vectorAt = (s) => (s < 2 ? null : s % 2 === 0 ? UP : DOWN);
  const trail = blochTrail({ step: 5, vectorAt, rotationAt: () => X_ROT });
  strictEqual(trail.length, 3);
});

test('inputs are not mutated', () => {
  const a = { x: 0, y: 0, z: 1 };
  const b = { x: 0, y: 0, z: -1 };
  const rot = { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI };
  blochTrail({ step: 1, vectorAt: (s) => (s ? b : a), rotationAt: () => rot });
  deepStrictEqual(a, UP);
  deepStrictEqual(b, DOWN);
  deepStrictEqual(rot, X_ROT);
  const chord = blochTrail({ step: 1, vectorAt: (s) => (s ? { x: 0, y: 0, z: 0 } : a), rotationAt: () => null });
  ok(chord[0].points[0] !== a);
});
