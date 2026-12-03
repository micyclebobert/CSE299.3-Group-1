import { renderCircuit } from '../canvas/Renderer.js';
import { theme } from './theme.js';
import { gridGeometry } from '../editor/gridGeometry.js';
import { gateSymbol } from '../canvas/gateSymbols.js';

export function initCanvasRenderer(app, canvas, ctx) {
  app.onRender(({
    circuit,
    purity,
    selectedCell,
    hoverCell,
    conflictCells,
    currentVirtualColumn,
    breakpoints,
    scale = 1,
  } = {}) => {
    if (!circuit) return;
    const dpr = window.devicePixelRatio || 1;
    const options = { labelGutter: gridGeometry.labelGutter, purity, selectedCell, hoverCell, conflictCells, currentVirtualColumn, breakpoints, scale };
    // Lay the circuit out first: when it outgrows the panel the canvas grows (min size) and the
    // panel scrolls, instead of clipping columns/rows that could then never be reached.
    const drawing = renderCircuit(circuit, theme, options);
    canvas.style.minWidth = Math.ceil(drawing.rects.totalWidth + 24) + 'px';
    canvas.style.minHeight = Math.ceil(drawing.rects.totalHeight + 24) + 'px';
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : 680;
    const cssH = rect.height > 0 ? rect.height : 660;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const { gateFill, gateStroke, foreground, entanglementGlow, entropyAccent } = theme;
    for (const g of drawing.gates) {
      if (g.kind === 'label') {
        ctx.fillStyle = g.color; ctx.font = '13px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, g.x - 4, g.y);
      } else if (g.kind === 'rowSeparator') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'line') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'controlLine') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'controlDot') {
        ctx.beginPath();
        ctx.arc(g.x, g.y, 4, 0, Math.PI * 2);
        if (g.on) {
          ctx.fillStyle = g.color; ctx.fill();
        } else {
          // Anti-control: hollow ring, clearly distinct from a filled control.
          ctx.fillStyle = theme.background; ctx.fill();
          ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.stroke();
        }
      } else if (g.kind === 'targetCircle') {
        // The ⊕/⊗ glyphs already contain their own circle; stroking an extra
        // arc here produced two concentric circles.
        ctx.fillStyle = g.color; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const symbol = gateSymbol(g.gateId) ?? '\u2295';
        ctx.fillText(symbol, g.x, g.y);
      } else if (g.kind === 'czPhase') {
        ctx.fillStyle = g.color; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Z', g.x, g.y);
      } else if (g.kind === 'swapCross') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'swapLine') {
        ctx.strokeStyle = g.color || foreground; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'gate') {
        ctx.fillStyle = g.color; ctx.strokeStyle = g.stroke; ctx.lineWidth = g.lineWidth || 1.5;
        ctx.fillRect(g.x, g.y, g.w, g.h); ctx.strokeRect(g.x, g.y, g.w, g.h);
        ctx.fillStyle = foreground; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const maxW = Math.max(g.w - 6, 10);
        if (g.thetaRad !== undefined) {
          // Name on top, angle below in a smaller font, so neither overflows the cell.
          ctx.fillText(g.gateId, g.cx, g.cy - 7, maxW);
          ctx.font = '10px system-ui';
          ctx.fillText(`\u03b8=${g.thetaRad.toFixed(2)}`, g.cx, g.cy + 8, maxW);
        } else {
          ctx.fillText(g.gateId, g.cx, g.cy, maxW);
        }
      } else if (g.kind === 'subcircuitBox') {
        ctx.fillStyle = g.color; ctx.strokeStyle = g.stroke; ctx.lineWidth = g.lineWidth;
        ctx.fillRect(g.x, g.y, g.w, g.h); ctx.strokeRect(g.x, g.y, g.w, g.h);
        ctx.fillStyle = foreground; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(g.label, g.cx, g.cy, g.w - 8);
      } else if (g.kind === 'subcircuitPin') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'rowGlow') {
        ctx.save(); ctx.globalAlpha = g.alpha; ctx.fillStyle = g.color; ctx.fillRect(g.x, g.y, g.w, g.h); ctx.restore();
      } else if (g.kind === 'breakpointMarker') {
        ctx.fillStyle = g.color; ctx.fillRect(g.x, g.y, g.w, g.h);
      } else if (g.kind === 'currentColumnMarker') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      }
    }
  });
}

export { initCanvasRenderer as canvasRenderer };
