// =============================================================================
// src/ui/panel/blochMotion.js
// -----------------------------------------------------------------------------
// Pure model of the Bloch arrow gliding between two debugger steps along the
// trail path. Each moving segment gets an equal share of the progress; inside a
// segment the position is interpolated by point index. DOM-free.
// =============================================================================

export function blochMotion({ fromStep, toStep, trailAt }) {
  if (fromStep === toStep) return null;
  const lo = Math.min(fromStep, toStep);
  const hi = Math.max(fromStep, toStep);
  const moving = trailAt(hi).filter((seg) => seg.step > lo);
  if (moving.length === 0) return null;
  return { base: trailAt(lo), moving, forward: toStep > fromStep };
}

const lerp = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });

export function motionFrame(motion, u) {
  const clamped = Math.max(0, Math.min(1, u));
  const p = motion.forward ? clamped : 1 - clamped;
  const count = motion.moving.length;
  const t = p * count;
  const j = Math.min(Math.floor(t), count - 1);
  const f = t - j;
  const seg = motion.moving[j];
  const idx = f * (seg.points.length - 1);
  const i0 = Math.min(Math.floor(idx), seg.points.length - 1);
  const tip = i0 >= seg.points.length - 1 ? { ...seg.points[seg.points.length - 1] } : lerp(seg.points[i0], seg.points[i0 + 1], idx - i0);
  const trail = [...motion.base, ...motion.moving.slice(0, j)];
  const cut = seg.points.slice(0, i0 + 1).map((pt) => ({ ...pt }));
  if (idx - i0 > 0) cut.push({ ...tip });
  if (cut.length >= 2) trail.push({ ...seg, points: cut });
  return { trail, tip };
}

export function motionDuration(motion) {
  return Math.min(900, 320 + 160 * (motion.moving.length - 1));
}
