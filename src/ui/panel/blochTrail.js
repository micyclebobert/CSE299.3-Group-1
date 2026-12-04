// =============================================================================
// src/ui/panel/blochTrail.js
// -----------------------------------------------------------------------------
// Builds the recent path of one qubit's Bloch vector as fading segments. A step
// whose gate rotation explains the change is drawn as a true arc on the sphere;
// anything else (entanglement, measurement, unknown gate) is a straight chord.
// =============================================================================

import { rotateAbout } from './_blochRotation.js';

export const TRAIL_SEGMENTS = 8;
const MOTION_EPS = 1e-9;
const ARC_MATCH_EPS = 1e-6;

export function trailAlpha(age) {
  return Math.max(0.15, 0.75 - 0.08 * age);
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
    newestFirst.push({ points, age: newestFirst.length });
  }
  return newestFirst.reverse();
}
