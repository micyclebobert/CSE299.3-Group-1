import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { animateBloch, prefersReducedMotion } from '../../../src/ui/panel/_blochAnimator.js';

function fake() {
  const q = [];
  const clock = { t: 0 };
  return { q, clock, raf: (fn) => { q.push(fn); }, now: () => clock.t, step(dt) { clock.t += dt; const fn = q.shift(); if (fn) fn(); } };
}

test('frames are monotonic and end with exactly 1 then onDone once', () => {
  const f = fake();
  const frames = [];
  let done = 0;
  animateBloch({ duration: 100, onFrame: (u) => frames.push(u), onDone: () => { done += 1; }, raf: f.raf, now: f.now });
  for (let i = 0; i < 20; i += 1) f.step(30);
  ok(frames.length >= 2);
  for (let i = 1; i < frames.length; i += 1) ok(frames[i] >= frames[i - 1]);
  strictEqual(frames[frames.length - 1], 1);
  strictEqual(frames.filter((u) => u === 1).length, 1);
  strictEqual(done, 1);
  strictEqual(f.q.length, 0);
});

test('cancel stops further frames and onDone', () => {
  const f = fake();
  const frames = [];
  let done = 0;
  const cancel = animateBloch({ duration: 100, onFrame: (u) => frames.push(u), onDone: () => { done += 1; }, raf: f.raf, now: f.now });
  f.step(10);
  cancel();
  const n = frames.length;
  f.step(500);
  strictEqual(frames.length, n);
  strictEqual(done, 0);
});

test('without raf the animation finishes synchronously', () => {
  const frames = [];
  let done = 0;
  const saved = globalThis.requestAnimationFrame;
  delete globalThis.requestAnimationFrame;
  try {
    animateBloch({ duration: 100, onFrame: (u) => frames.push(u), onDone: () => { done += 1; } });
  } finally { if (saved) globalThis.requestAnimationFrame = saved; }
  deepStrictEqual(frames, [1]);
  strictEqual(done, 1);
});

test('prefersReducedMotion reads matchMedia and tolerates its absence', () => {
  strictEqual(prefersReducedMotion({ matchMedia: (q) => ({ matches: /reduce/.test(q) }) }), true);
  strictEqual(prefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false);
  strictEqual(prefersReducedMotion({}), false);
  strictEqual(prefersReducedMotion(null), false);
});
