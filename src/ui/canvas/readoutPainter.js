// Paints the row-end readout items emitted by canvas/readoutItems.js.

export function paintReadout(ctx, g) {
  if (g.kind === 'readoutBar') {
    ctx.fillStyle = g.track; ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.fillStyle = g.fill; ctx.fillRect(g.x, g.y, g.w * g.frac, g.h);
    ctx.fillStyle = g.color; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g.text, g.textX, g.textY);
  } else if (g.kind === 'readoutPending') {
    ctx.fillStyle = g.color; ctx.font = '12px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g.text, g.x, g.y);
  } else if (g.kind === 'readoutBloch') {
    ctx.strokeStyle = g.ring; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(g.cx - g.r, g.cy); ctx.lineTo(g.cx + g.r, g.cy); ctx.moveTo(g.cx, g.cy - g.r); ctx.lineTo(g.cx, g.cy + g.r);
    ctx.globalAlpha = 0.35; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = g.color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(g.cx, g.cy); ctx.lineTo(g.tipX, g.tipY); ctx.stroke();
    ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(g.tipX, g.tipY, 2, 0, Math.PI * 2); ctx.fill();
    // y indicator (right-handed view, +y INTO the screen): a cross-marked dot for +y, a ringed dot for -y.
    const dy = Math.abs(g.y);
    if (dy > 0.05) {
      const mx = g.cx + g.r + 5; const mr = 1.5 + 1.5 * dy;
      ctx.strokeStyle = g.yColor; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(mx, g.cy, mr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = g.yColor;
      if (g.y > 0) {
        ctx.beginPath(); ctx.moveTo(mx - mr, g.cy - mr); ctx.lineTo(mx + mr, g.cy + mr);
        ctx.moveTo(mx - mr, g.cy + mr); ctx.lineTo(mx + mr, g.cy - mr); ctx.stroke();
      } else { ctx.beginPath(); ctx.arc(mx, g.cy, 1, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (g.kind === 'readoutBadge') {
    // Chain glyph: two interlocked rings.
    ctx.save(); ctx.globalAlpha = g.alpha; ctx.strokeStyle = g.color; ctx.lineWidth = 1.5;
    const off = g.r * 0.6;
    ctx.beginPath(); ctx.arc(g.cx - off, g.cy, g.r * 0.8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(g.cx + off, g.cy, g.r * 0.8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export const readoutPainter = Object.freeze({
  paintReadout,
});
