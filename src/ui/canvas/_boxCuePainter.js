// =============================================================================
// src/ui/canvas/_boxCuePainter.js
// -----------------------------------------------------------------------------
// Mode cue for a 'subcircuitBox' item: dashed step separators inside an expanded
// box, and a small corner badge ("3 steps" on a collapsed multi-step box, a tab
// glyph on an expanded one). Colours come from the item (theme tokens).
// =============================================================================

const SEPARATOR_ALPHA = 0.45;
const DASH = [4, 4];

export function paintBoxCue(ctx, g) {
  if (Array.isArray(g.stepSeparators) && g.stepSeparators.length > 0) {
    ctx.save();
    ctx.globalAlpha = SEPARATOR_ALPHA;
    ctx.strokeStyle = g.stroke;
    ctx.lineWidth = 1;
    ctx.setLineDash(DASH);
    for (const x of g.stepSeparators) { ctx.beginPath(); ctx.moveTo(x, g.y + 3); ctx.lineTo(x, g.y + g.h - 3); ctx.stroke(); }
    ctx.restore();
  }
  if (g.badge) {
    ctx.save();
    ctx.fillStyle = g.badgeColor ?? g.stroke;
    ctx.font = '9px system-ui';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(g.badge, g.x + g.w - 4, g.y + 3, Math.max(g.w - 8, 10));
    ctx.restore();
  }
}
