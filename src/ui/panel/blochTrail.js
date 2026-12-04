// =============================================================================
// src/ui/panel/blochTrail.js
// -----------------------------------------------------------------------------
// Builds the recent path of one qubit's Bloch vector as segments, oldest first,
// each tagged with the step that produced it. A step whose gate rotation explains
// the change is a true arc on the sphere; anything else (entanglement, SWAP,
// unknown gate) is a straight chord. The fade runs along the whole trail.
// =============================================================================

import { rotateAbout } from './_blochRotation.js';

export const TRAIL_SEGMENTS = 8;
const MOTION_EPS = 1e-9;
const ARC_MATCH_EPS = 1e-6;

const TRAIL_MIN_ALPHA = 0.05;
const TRAIL_MAX_ALPHA = 0.9;

// Opacity at position t along the trail: 0 = its oldest end (almost invisible), 1 = the arrow tip.
export function trailAlpha(t) {
  const c = Math.max(0, Math.min(1, t));
  return TRAIL_MIN_ALPHA + (TRAIL_MAX_ALPHA - TRAIL_MIN_ALPHA) * c;
}

// Position (0..1) of point i of segment j (oldest first) in a trail of `count` segments; every
// segment gets an equal share, so the fade runs smoothly along arcs and across segment joins.
export function trailPosition(j, i, pointCount, count) {
  if (count <= 0) return 1;
  return (j + (pointCount > 1 ? i / (pointCount - 1) : 1)) / count;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function blochTrail({ step, vectorAt, rotationAt, maxSegments = TRAIL_SEGMENTS, arcSteps = 24 }) {
  if (!Number.isInteger(step) || step <= 0) return [];
  const newestFirst = [];
  for (let s = step; s >= 1 && newestFirst.length < maxSegments; s--) {
    const a = vectorAt(s - 1);
    const b = vectorAt(s);
    if (!a || !b) break;
    if (dist(a, b) < MOTION_EPS) continue;
    const rot = rotationAt(s);
    let points = [{ ...a }, { ...b }];
    if (rot && dist(rotateAbout(a, rot.axis, rot.angle), b) < ARC_MATCH_EPS) {
      points = [];
      for (let k = 0; k <= arcSteps; k++) points.push(rotateAbout(a, rot.axis, (rot.angle * k) / arcSteps));
    }
    newestFirst.push({ points, age: newestFirst.length, step: s });
  }
  return newestFirst.reverse();
}
