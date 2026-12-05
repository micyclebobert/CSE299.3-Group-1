import { Renderer } from '../../canvas/Renderer.js';
import { getActiveTheme } from '../style/theme.js';
import { gridGeometry } from '../../editor/gridGeometry.js';
import { gateSymbol } from '../../canvas/_gateSymbols.js';
import { paintReadout } from './_readoutPainter.js';
import { paintPlayhead } from './_playheadPainter.js';
import { paintCursor } from './_cursorPainter.js';
import { paintBoxCue } from './_boxCuePainter.js';
import { viewportOf, stickyOffsets, shiftItem, isLabelItem, isReadoutItem } from './_stickyGutters.js';
import { paintStickyBackings } from './_stickyPainter.js';

const MIN_COLUMNS = gridGeometry.minColumns;
const TINT_ALPHA = 0.28;
const EMPTY_HINT = 'Click a gate, then click a cell \u2014 or press Ctrl+Shift+P';

export function canvasRenderer(app, canvas, ctx) {
  let last = null;
  const paint = ({
    circuit,
    purity,
    readouts,
    readoutsDeferred,
    selectedCell,
    hoverCell,
    conflictCells,
    selection,
    highlights,
    rubberBand,
    cursor,
    cursorGhost,
    pastePreview,
    currentVirtualColumn,
    breakpoints,
    playheadBoundary,
    playheadLabel,
    rulerHover,
    ribbon,
    highlightBasis,
    scale = 1,
  } = {}) => {
    if (!circuit) return;
    const theme = getActiveTheme();
    const dpr = window.devicePixelRatio || 1;
    const options = { labelGutter: gridGeometry.labelGutter, headerHeight: gridGeometry.rulerHeight, minColumns: MIN_COLUMNS, emptyHint: EMPTY_HINT, purity, readouts, readoutsDeferred, readoutGutter: gridGeometry.readoutGutter, selectedCell, hoverCell, conflictCells, selection, highlights, rubberBand, cursor, cursorGhost, pastePreview, currentVirtualColumn, breakpoints, playheadBoundary, playheadLabel, rulerHover, ribbon, highlightBasis, scale };
    // Lay the circuit out first: when it outgrows the panel the canvas grows (min size) and the
    // panel scrolls, instead of clipping columns/rows that could then never be reached.
    const drawing = Renderer(circuit, theme, options);
    canvas.style.minWidth = Math.ceil(drawing.rects.totalWidth + 24) + 'px';
    canvas.style.minHeight = Math.ceil(drawing.rects.totalHeight + 24) + 'px';
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : 680;
    const cssH = rect.height > 0 ? rect.height : 660;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const { foreground } = theme;
    const drawItem = (g) => {
      if (g.kind === 'label') {
        ctx.fillStyle = g.color; ctx.font = '13px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, g.x - 4, g.y);
      } else if (g.kind === 'inputLabel') {
        ctx.fillStyle = g.color; ctx.font = '11px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, g.x - 4, g.y);
      } else if (g.kind === 'rulerLabel') {
        ctx.fillStyle = g.color; ctx.font = (g.bold ? 'bold ' : '') + '11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, g.x, g.y);
      } else if (g.kind === 'rowLine') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'emptyHint') {
        ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const pad = 10;
        const width = (ctx.measureText ? ctx.measureText(g.text).width : g.text.length * 7) + pad * 2;
        ctx.fillStyle = theme.background; ctx.fillRect(g.x - width / 2, g.y - 14, width, 28);
        ctx.fillStyle = g.color; ctx.fillText(g.text, g.x, g.y);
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
        ctx.fillRect(g.x, g.y, g.w, g.h);
        tintBox(ctx, g);
        ctx.strokeRect(g.x, g.y, g.w, g.h);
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
        ctx.fillRect(g.x, g.y, g.w, g.h);
        tintBox(ctx, g);
        ctx.strokeRect(g.x, g.y, g.w, g.h);
        ctx.fillStyle = foreground; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(g.label, g.cx, g.cy, g.w - 8);
        paintBoxCue(ctx, g);
      } else if (g.kind === 'subcircuitPin') {
        ctx.strokeStyle = g.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      } else if (g.kind === 'rowGlow') {
        ctx.save(); ctx.globalAlpha = g.alpha; ctx.fillStyle = g.color; ctx.fillRect(g.x, g.y, g.w, g.h); ctx.restore();
      } else if (g.kind === 'selectionCell' || g.kind === 'selectionBand' || g.kind === 'rubberBand') {
        ctx.save(); ctx.globalAlpha = g.alpha; ctx.fillStyle = g.color; ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.globalAlpha = 1; ctx.strokeStyle = g.color; ctx.lineWidth = 1; if (g.kind !== 'selectionBand') ctx.strokeRect(g.x, g.y, g.w, g.h); ctx.restore();
      } else if (g.kind === 'cursorCell' || g.kind === 'pastePreview') {
        paintCursor(ctx, g);
      } else if (g.kind === 'breakpointMarker' || g.kind.startsWith('playhead') || g.kind.startsWith('ribbon')) {
        paintPlayhead(ctx, g);
      } else if (g.kind === 'readoutBar' || g.kind === 'readoutPending' || g.kind === 'readoutBloch' || g.kind === 'readoutBadge') {
        paintReadout(ctx, g);
      }
    };
    // Row labels and readouts are pinned to the visible edges of the scrolling editor: the grid is
    // drawn first, then opaque backings, then the shifted gutter items on top.
    const hasReadouts = drawing.gates.some(isReadoutItem);
    const readoutWidth = hasReadouts ? gridGeometry.readoutGutter * scale : 0;
    const labelWidth = gridGeometry.labelGutter * scale;
    const offsets = stickyOffsets(viewportOf(canvas), { labelWidth, readoutLeft: drawing.rects.totalWidth - readoutWidth, readoutWidth });
    for (const g of drawing.gates) if (!isLabelItem(g) && !isReadoutItem(g)) drawItem(g);
    paintStickyBackings(ctx, {
      theme, height: cssH, labelX: offsets.labelDx, labelWidth, showLabels: offsets.labelDx > 0,
      readoutX: drawing.rects.totalWidth - readoutWidth + offsets.readoutDx, readoutWidth, showReadouts: hasReadouts,
      headerY: (gridGeometry.rulerHeight * scale) / 2,
    });
    for (const g of drawing.gates) {
      if (isLabelItem(g)) drawItem(shiftItem(g, offsets.labelDx));
      else if (isReadoutItem(g)) drawItem(shiftItem(g, offsets.readoutDx));
    }
  };
  app.onRender((payload) => { last = payload; paint(payload ?? {}); });
  // Scrolling moves the pinned gutters: repaint from the last payload (no controller round trip).
  const scroller = canvas.parentElement;
  if (scroller && typeof scroller.addEventListener === 'function') {
    scroller.addEventListener('scroll', () => { if (last) paint(last); }, { passive: true });
  }
}


// Translucent family colour over the box fill: keeps the foreground label readable in both themes.
function tintBox(ctx, g) {
  if (!g.tint) return;
  ctx.save(); ctx.globalAlpha = TINT_ALPHA; ctx.fillStyle = g.tint; ctx.fillRect(g.x, g.y, g.w, g.h); ctx.restore();
}
