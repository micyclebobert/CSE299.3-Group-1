// =============================================================================
// src/ui/canvas/cursorPainter.js
// -----------------------------------------------------------------------------
// Paints the keyboard cursor cell (solid outline, armed-gate ghost label) and the
// pending-paste footprint (dashed outline) from cursorItems display items.
// =============================================================================

export function paintCursor(ctx, g) {
  ctx.save();
  ctx.strokeStyle = g.color;
  ctx.fillStyle = g.color;
  if (g.kind === 'pastePreview') {
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.12; ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.globalAlpha = 1; ctx.strokeRect(g.x, g.y, g.w, g.h);
  } else {
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2);
    if (g.label) {
      // The armed gate as a translucent ghost: Enter or Space drops it here.
      ctx.setLineDash([4, 3]);
      ctx.globalAlpha = 0.22; ctx.fillRect(g.x + 4, g.y + 4, g.w - 8, g.h - 8);
      ctx.globalAlpha = 0.9; ctx.strokeRect(g.x + 4, g.y + 4, g.w - 8, g.h - 8);
      ctx.setLineDash([]);
      ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(g.label, g.x + g.w / 2, g.y + g.h / 2, g.w - 12);
    }
  }
  ctx.restore();
}

export const cursorPainter = Object.freeze({
  paintCursor,
});
