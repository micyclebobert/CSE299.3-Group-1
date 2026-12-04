import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { blochMotion, motionFrame, motionDuration } from '../../../src/ui/panel/blochMotion.js';

const near = (a, b) => ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
const at = (v, x, y, z) => { near(v.x, x); near(v.y, y); near(v.z, z); };
const seg = (step, pts) => ({ points: pts.map(([x, y, z]) => ({ x, y, z })), age: 0, step });
const s1 = seg(1, [[0, 0, 1], [1, 0, 0]]);
const s2 = seg(2, [[1, 0, 0], [0, 1, 0]]);
const trails = { 0: [], 1: [s1], 2: [s1, s2] };
const trailAt = (s) => trails[s];

test('no motion for equal steps or when the qubit did not move', () => {
  strictEqual(blochMotion({ fromStep: 1, toStep: 1, trailAt }), null);
  strictEqual(blochMotion({ fromStep: 2, toStep: 3, trailAt: (s) => (s === 3 ? [s1, s2] : trails[s]) }), null);
});

test('forward glide runs old position to new position', () => {
  const m = blochMotion({ fromStep: 0, toStep: 2, trailAt });
  strictEqual(m.forward, true);
  deepStrictEqual(m.base, []);
  strictEqual(m.moving.length, 2);
  const f0 = motionFrame(m, 0);
  at(f0.tip, 0, 0, 1);
  strictEqual(f0.trail.length, 0);
  const f1 = motionFrame(m, 1);
  at(f1.tip, 0, 1, 0);
  deepStrictEqual(f1.trail, [s1, s2]);
  const mid = motionFrame(m, 0.5);
  at(mid.tip, 1, 0, 0);
  strictEqual(mid.trail.length, 1);
});

test('partial frames cut the current segment at its share', () => {
  const m = blochMotion({ fromStep: 0, toStep: 2, trailAt });
  const f = motionFrame(m, 0.25);
  at(f.tip, 0.5, 0, 0.5);
  strictEqual(f.trail.length, 1);
  strictEqual(f.trail[0].points.length, 2);
  at(f.trail[0].points[1], 0.5, 0, 0.5);
});

test('backward is the mirror: starts at the high position, trail shrinks', () => {
  const m = blochMotion({ fromStep: 2, toStep: 0, trailAt });
  strictEqual(m.forward, false);
  at(motionFrame(m, 0).tip, 0, 1, 0);
  deepStrictEqual(motionFrame(m, 0).trail, [s1, s2]);
  at(motionFrame(m, 1).tip, 0, 0, 1);
  strictEqual(motionFrame(m, 1).trail.length, 0);
  at(motionFrame(m, 0.5).tip, 1, 0, 0);
});

test('a partial move keeps the base trail', () => {
  const m = blochMotion({ fromStep: 1, toStep: 2, trailAt });
  deepStrictEqual(m.base, [s1]);
  strictEqual(m.moving.length, 1);
  deepStrictEqual(motionFrame(m, 1).trail, [s1, s2]);
});

test('inputs are not mutated and motionDuration is capped', () => {
  const before = JSON.stringify(trails);
  const m = blochMotion({ fromStep: 0, toStep: 2, trailAt });
  motionFrame(m, 0.3);
  strictEqual(JSON.stringify(trails), before);
  strictEqual(motionDuration({ moving: [s1] }), 320);
  strictEqual(motionDuration({ moving: new Array(8).fill(s1) }), 900);
});
