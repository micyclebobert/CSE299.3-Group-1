import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import { blochTrail, trailAlpha, TRAIL_SEGMENTS } from '../../../src/ui/panel/blochTrail.js';

const near = (a, b, e = 1e-12) => Math.abs(a - b) < e;
const X_ROT = { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI };
const UP = { x: 0, y: 0, z: 1 };
const DOWN = { x: 0, y: 0, z: -1 };

test('trailAlpha starts at 0.75, decreases and floors at 0.15', () => {
  ok(near(trailAlpha(0), 0.75));
  ok(trailAlpha(1) < trailAlpha(0));
  ok(trailAlpha(3) < trailAlpha(2));
  ok(near(trailAlpha(100), 0.15));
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
