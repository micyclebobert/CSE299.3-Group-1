// =============================================================================
// src/ui/panel/_blochRotation.js
// -----------------------------------------------------------------------------
// Pure maths turning a flattened single-qubit gate into the Bloch-sphere
// rotation it performs (axis + angle, global phase removed), and applying such
// a rotation to a vector. Used by the Bloch trail to draw arcs instead of chords.
// =============================================================================

const EPS_IDENTITY = 1e-12;
const EPS_PI = 1e-9;

function unitAxis(x, y, z) {
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}

export function gateRotation(flat) {
  if (!flat || flat.length !== 8) return null;
  for (let i = 0; i < 8; i++) if (!Number.isFinite(flat[i])) return null;
  const [ar, ai, br, bi, cr, ci, dr, di] = flat;
  const detRe = ar * dr - ai * di - (br * cr - bi * ci);
  const detIm = ar * di + ai * dr - (br * ci + bi * cr);
  const mod = Math.hypot(detRe, detIm);
  if (mod < EPS_IDENTITY) return null;
  const root = Math.sqrt(mod);
  const half = Math.atan2(detIm, detRe) / 2;
  const sr = root * Math.cos(half);
  const si = root * Math.sin(half);
  const norm = sr * sr + si * si;
  // multiply by conj(sqrtDet) / |sqrtDet|^2 to divide
  const div = (re, im) => [(re * sr + im * si) / norm, (im * sr - re * si) / norm];
  const v00 = div(ar, ai);
  const v01 = div(br, bi);
  const v10 = div(cr, ci);
  const v11 = div(dr, di);
  let w = (v00[0] + v11[0]) / 2;
  let sx = -(v01[1] + v10[1]) / 2;
  let sy = (v10[0] - v01[0]) / 2;
  let sz = -(v00[1] - v11[1]) / 2;
  if (w < 0) {
    w = -w;
    sx = -sx;
    sy = -sy;
    sz = -sz;
  }
  const s = Math.hypot(sx, sy, sz);
  if (s < EPS_IDENTITY) return null;
  let axis = unitAxis(sx, sy, sz);
  if (Math.abs(w) < EPS_PI) {
    const lead = [axis.x, axis.y, axis.z].find((c) => Math.abs(c) > EPS_PI);
    if (lead < 0) axis = { x: -axis.x, y: -axis.y, z: -axis.z };
  }
  return { axis, angle: 2 * Math.atan2(s, w) };
}

export function rotateAbout(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = axis.x * v.x + axis.y * v.y + axis.z * v.z;
  const k = dot * (1 - c);
  return {
    x: v.x * c + (axis.y * v.z - axis.z * v.y) * s + axis.x * k,
    y: v.y * c + (axis.z * v.x - axis.x * v.z) * s + axis.y * k,
    z: v.z * c + (axis.x * v.y - axis.y * v.x) * s + axis.z * k,
  };
}

const ALIAS = { CNOT: 'X', Toffoli: 'X', CZ: 'Z' };

export function rowRotation(instructions, q, lookupGate) {
  const target = instructions.find((ins) => ins.target === q);
  if (!target) return null;
  if (target.gateId === 'SWAP') return null;
  if (instructions.some((ins) => ins.target2 === q)) return null;
  try {
    const flat = lookupGate(ALIAS[target.gateId] ?? target.gateId, target.thetaRad);
    return flat ? gateRotation(flat) : null;
  } catch {
    return null;
  }
}
