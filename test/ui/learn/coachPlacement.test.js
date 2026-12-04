import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { coachPlacement } from '../../../src/ui/learn/coachPlacement.js';

const viewport = { width: 1000, height: 700 };
const card = { width: 300, height: 200 };
const hits = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const box = (p) => ({ ...p, ...card });

test('never covers the target or an avoid rect when room exists', () => {
  const target = { left: 100, top: 100, width: 400, height: 150 };
  const bottom = { left: 0, top: 480, width: 1000, height: 220 };
  const pos = coachPlacement({ target, card, viewport, avoid: [bottom] });
  ok(!hits(box(pos), target));
  ok(!hits(box(pos), bottom));
});

test('prefers the side of the target with the most free space', () => {
  const left = coachPlacement({ target: { left: 20, top: 100, width: 100, height: 100 }, card, viewport });
  ok(left.left > 120);
  const right = coachPlacement({ target: { left: 880, top: 100, width: 100, height: 100 }, card, viewport });
  ok(right.left + card.width < 880);
});

test('stays inside the viewport and handles a missing target', () => {
  const pos = coachPlacement({ target: null, card, viewport });
  ok(pos.left >= 0 && pos.top >= 0 && pos.left + card.width <= viewport.width && pos.top + card.height <= viewport.height);
  strictEqual(typeof coachPlacement({ target: { left: 0, top: 0, width: 1000, height: 700 }, card, viewport }).left, 'number');
});
