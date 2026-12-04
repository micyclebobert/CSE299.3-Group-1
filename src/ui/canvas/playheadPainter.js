// Paints the playhead items (canvas/playheadItems.js), the state ribbon (canvas/ribbonItems.js)
// and the breakpoint dots of the ruler.

export function paintPlayhead(ctx, g) {
  if (g.kind === 'playheadShade') {
    ctx.save(); ctx.globalAlpha = g.alpha; ctx.fillStyle = g.color; ctx.fillRect(g.x, g.y, g.w, g.h); ctx.restore();
  } else if (g.kind === 'playheadLine') {
    ctx.strokeStyle = g.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
  } else if (g.kind === 'playheadLabel') {
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const width = (ctx.measureText ? ctx.measureText(g.text).width : g.text.length * 6) + 6;
    ctx.fillStyle = g.fill; ctx.fillRect(g.x - width / 2, g.y - 6, width, 12);
    ctx.fillStyle = g.color; ctx.fillText(g.text, g.x, g.y);
  } else if (g.kind === 'breakpointMarker') {
    ctx.save(); ctx.globalAlpha = g.ghost ? 0.35 : 1; ctx.fillStyle = g.color;
    ctx.beginPath(); ctx.arc(g.x + g.w / 2, g.y + g.h / 2, g.w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (g.kind === 'ribbonBar') {
    ctx.fillStyle = g.track; ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.fillStyle = g.fill; ctx.fillRect(g.x, g.y, g.w * g.frac, g.h);
  } else if (g.kind === 'ribbonBloch') {
    ctx.strokeStyle = g.ring; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.cx, g.cy); ctx.lineTo(g.tipX, g.tipY); ctx.stroke();
  }
}

export const playheadPainter = Object.freeze({
  paintPlayhead,
});
