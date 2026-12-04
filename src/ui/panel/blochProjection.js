// =============================================================================
// src/ui/panel/blochProjection.js
// -----------------------------------------------------------------------------
// Pure 3D view maths for the Bloch grid. The shared view is two angles: yaw
// (turn about the vertical z axis) and pitch (tilt toward the viewer). Screen
// x is right, screen y is up, depth > 0 faces the viewer. The map is right-handed
// (determinant +1): at yaw 0, pitch 0 Bloch x is right, z is up and +y points INTO
// the screen, so x cross y = z holds on screen.
// =============================================================================

export const DEFAULT_VIEW = Object.freeze({ yaw: 0.5, pitch: 0.4 });
export const MAX_PITCH = 1.45;
const RADIANS_PER_PIXEL = 0.01;

export function rotateBloch(p, { yaw, pitch }) {
  const x1 = p.x * Math.cos(yaw) - p.y * Math.sin(yaw);
  const y1 = p.x * Math.sin(yaw) + p.y * Math.cos(yaw);
  return {
    sx: x1,
    sy: p.z * Math.cos(pitch) + y1 * Math.sin(pitch),
    depth: p.z * Math.sin(pitch) - y1 * Math.cos(pitch),
  };
}

// A pointer drag of (dx, dy) pixels turns the view; pitch is clamped short of the poles.
export function dragView(view, dx, dy) {
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, view.pitch + dy * RADIANS_PER_PIXEL));
  return { yaw: view.yaw + dx * RADIANS_PER_PIXEL, pitch };
}

// Points of the great circle normal to `axis` ('x' | 'y' | 'z'), `steps` + 1 of them (closed).
export function greatCircle(axis, steps = 48) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (2 * Math.PI * i) / steps;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pts.push(axis === 'z' ? { x: c, y: s, z: 0 } : axis === 'y' ? { x: c, y: 0, z: s } : { x: 0, y: c, z: s });
  }
  return pts;
}

export const POLES = Object.freeze([
  { label: '|0⟩', x: 0, y: 0, z: 1 }, { label: '|1⟩', x: 0, y: 0, z: -1 },
  { label: '|+⟩', x: 1, y: 0, z: 0 }, { label: '|−⟩', x: -1, y: 0, z: 0 },
  { label: '|i⟩', x: 0, y: 1, z: 0 }, { label: '|−i⟩', x: 0, y: -1, z: 0 },
]);

export const blochProjection = Object.freeze({
  DEFAULT_VIEW,
  MAX_PITCH,
  rotateBloch,
  dragView,
  greatCircle,
  POLES,
});
