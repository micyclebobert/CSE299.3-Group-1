// =============================================================================
// src/ui/canvas/stickyPainter.js
// -----------------------------------------------------------------------------
// Opaque backings with a thin separator behind the pinned gutters, so the grid scrolls
// underneath them. The readout backing also carries a tiny "click a row" caption.
// =============================================================================

export function paintStickyBackings(ctx, { theme, height, labelX, labelWidth, showLabels, readoutX, readoutWidth, showReadouts, headerY }) {
  ctx.save();
  ctx.fillStyle = theme.background;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  if (showLabels) {
    ctx.fillRect(labelX, 0, labelWidth, height);
    ctx.beginPath(); ctx.moveTo(labelX + labelWidth - 0.5, 0); ctx.lineTo(labelX + labelWidth - 0.5, height); ctx.stroke();
  }
  if (showReadouts) {
    ctx.fillRect(readoutX, 0, readoutWidth, height);
    ctx.beginPath(); ctx.moveTo(readoutX + 0.5, 0); ctx.lineTo(readoutX + 0.5, height); ctx.stroke();
    ctx.fillStyle = theme.textMuted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Row readouts (click)', readoutX + 12, headerY);
  }
  ctx.restore();
}

export const stickyPainter = Object.freeze({
  paintStickyBackings,
});
