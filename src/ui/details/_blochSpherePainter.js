// =============================================================================
// src/ui/details/_blochSpherePainter.js
// -----------------------------------------------------------------------------
// Paints one labelled Bloch sphere (outline, equator, axes, recent-path trail with a smooth
// oldest-to-newest opacity ramp, state arrow)
// on a 2D context, reusing the inspector view's projection and entropy colouring.
// Colours come from the active theme. DOM-free: the context is injected.
// =============================================================================

import { getActiveTheme } from '../style/theme.js';
import { entropyColor } from './entropyColor.js';
import { trailAlpha, trailPosition } from '../panel/blochTrail.js';

const DEPTH = 0.35;

// Orthographic projection consistent with the equator ellipse (radii R and R*DEPTH):
// every unit vector lands inside the sphere outline. Right-handed view: x right,
// z up, +y INTO the screen (far side, drawn above the centre), so x cross y = z.
export function projectBloch(v, cx, cy, R) {
  const tx = cx + v.x * R;
  const ty = cy - v.z * R * Math.sqrt(1 - DEPTH * DEPTH) - v.y * R * DEPTH;
  return { tx, ty };
}

export function paintBlochSphere(ctx, { size, vector, entropy = 0, trail = [] }) {
  const theme = getActiveTheme();
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.36;
  ctx.clearRect(0, 0, size, size);
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.borderStrong;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  ctx.strokeStyle = theme.border;
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * DEPTH, 0, 0, 2 * Math.PI); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
  ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
  ctx.moveTo(cx, cy - R * DEPTH); ctx.lineTo(cx, cy + R * DEPTH);
  ctx.stroke();
  ctx.fillStyle = theme.textMuted;
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('|0⟩', cx, cy - R - 6);
  ctx.fillText('|1⟩', cx, cy + R + 14);
  ctx.fillText('|+⟩', cx + R + 14, cy + 4);
  ctx.fillText('|−⟩', cx - R - 14, cy + 4);
  ctx.fillText('|i⟩', cx + 14, cy - R * DEPTH - 6);
  ctx.fillText('|−i⟩', cx + 12, cy + R * DEPTH + 12);
  const color = entropyColor(entropy);
  const { tx, ty } = projectBloch(vector, cx, cy, R);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const count = trail.length;
  for (let j = 0; j < count; j += 1) {
    const pts = trail[j].points.map((p) => projectBloch(p, cx, cy, R));
    if (!pts.length) continue;
    for (let i = 1; i < pts.length; i += 1) {
      ctx.globalAlpha = trailAlpha(trailPosition(j, i, pts.length, count));
      ctx.beginPath(); ctx.moveTo(pts[i - 1].tx, pts[i - 1].ty); ctx.lineTo(pts[i].tx, pts[i].ty); ctx.stroke();
    }
    ctx.globalAlpha = trailAlpha(trailPosition(j, 0, pts.length, count));
    ctx.beginPath(); ctx.arc(pts[0].tx, pts[0].ty, 2.5, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.beginPath(); ctx.arc(tx, ty, 4, 0, 2 * Math.PI); ctx.fill();
}

