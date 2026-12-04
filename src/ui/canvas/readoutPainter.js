// Paints the row-end readout items emitted by canvas/readoutItems.js.

export function paintReadout(ctx, g) {
  if (g.kind === 'readoutBar') {
    ctx.fillStyle = g.track; ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.fillStyle = g.fill; ctx.fillRect(g.x, g.y, g.w * g.frac, g.h);
    ctx.fillStyle = g.color; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g.text, g.textX, g.textY);
  } else if (g.kind === 'readoutBloch') {
    ctx.strokeStyle = g.ring; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(g.cx - g.r, g.cy); ctx.lineTo(g.cx + g.r, g.cy); ctx.moveTo(g.cx, g.cy - g.r); ctx.lineTo(g.cx, g.cy + g.r);
    ctx.globalAlpha = 0.35; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = g.color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(g.cx, g.cy); ctx.lineTo(g.tipX, g.tipY); ctx.stroke();
    ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(g.tipX, g.tipY, 2, 0, Math.PI * 2); ctx.fill();
    // y indicator: dot on the disc rim, right side when +y, left when -y, shrinking toward 0.
    const dy = Math.abs(g.y);
    if (dy > 0.05) {
      ctx.fillStyle = g.yColor; ctx.beginPath();
      ctx.arc(g.cx + (g.y > 0 ? g.r + 4 : -g.r - 4), g.cy, 1 + 1.5 * dy, 0, Math.PI * 2); ctx.fill();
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
