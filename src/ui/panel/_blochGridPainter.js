// =============================================================================
// src/ui/panel/_blochGridPainter.js
// -----------------------------------------------------------------------------
// Paints one Bloch sphere of the grid on a 2D context for a shared rotated view:
// three great circles (back half faded), labelled poles, the recent-path trail
// (opacity ramps smoothly from oldest to newest, back half fainter) and the state vector arrow.
// Colours come from the active theme. DOM-free: the context is injected.
// =============================================================================

import { getActiveTheme } from '../style/theme.js';
import { entropyColor } from '../details/entropyColor.js';
import { trailAlpha, trailPosition } from './blochTrail.js';
import { rotateBloch, greatCircle, POLES } from './_blochProjection.js';

const BACK_ALPHA = 0.3;
const TRAIL_BACK = 0.4;

export function paintBlochGrid(ctx, { size, vector, entropy = 0, view, trail = [] }) {
  const theme = getActiveTheme();
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.34;
  const at = (p) => { const r = rotateBloch(p, view); return { x: cx + r.sx * R, y: cy - r.sy * R, depth: r.depth }; };
  ctx.clearRect(0, 0, size, size);
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.borderStrong;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  ctx.strokeStyle = theme.textMuted;
  for (const axis of ['x', 'y', 'z']) {
    const pts = greatCircle(axis).map(at);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.globalAlpha = pts[i].depth + pts[i - 1].depth >= 0 ? 0.8 : BACK_ALPHA;
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.foreground;
  for (const pole of POLES) {
    const p = at(pole);
    const out = at({ x: pole.x * 1.32, y: pole.y * 1.32, z: pole.z * 1.32 });
    ctx.globalAlpha = p.depth >= 0 ? 1 : 0.5;
    ctx.fillText(pole.label, out.x, out.y);
  }
  const color = entropyColor(entropy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const count = trail.length;
  for (let j = 0; j < count; j += 1) {
    const pts = trail[j].points.map(at);
    for (let i = 1; i < pts.length; i += 1) {
      const alpha = trailAlpha(trailPosition(j, i, pts.length, count));
      ctx.globalAlpha = alpha * (pts[i].depth + pts[i - 1].depth >= 0 ? 1 : TRAIL_BACK);
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
    if (pts.length) {
      const alpha = trailAlpha(trailPosition(j, 0, pts.length, count));
      ctx.globalAlpha = alpha * (pts[0].depth >= 0 ? 1 : TRAIL_BACK);
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 2.5, 0, 2 * Math.PI); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  const tip = at(vector);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(tip.x, tip.y, 4, 0, 2 * Math.PI); ctx.fill();
}

