import { columnX, rowY } from '../editor/_Layout.js';
import { gridGeometry } from '../editor/gridGeometry.js';
import { hasSpecialSymbol } from './_gateSymbols.js';
import { gateFamilyColor } from './gateFamily.js';
import { rulerItems, emptyHintItem } from './rulerItems.js';
import { readoutItems } from './readoutItems.js';
import { playheadItems } from './playheadItems.js';
import { ribbonItems, ribbonHeight } from './ribbonItems.js';
import { selectionItems, rubberBandItem, highlightItems } from './selectionItems.js';
import { basisBitFlags } from './basisBitFlags.js';
import { cursorItems } from './cursorItems.js';

const DEFAULT_COL_WIDTH = gridGeometry.colWidth;
const DEFAULT_COL_GAP = gridGeometry.colGap;
const DEFAULT_ROW_HEIGHT = gridGeometry.rowHeight;
const DEFAULT_ROW_GAP = gridGeometry.rowGap;
const DEFAULT_LABEL_GUTTER = gridGeometry.labelGutter;
// Distance from the grid edge to the right edge of the qN label; the |0> input label sits in between.
const INPUT_LABEL_WIDTH = 30;
const MAX_LINEAR_ENTROPY = 0.5;
// Peak glow opacity: keeps gates and target glyphs readable on maximally entangled rows.
const GLOW_MAX_ALPHA = 0.05;
const BASIS_ALPHA = 0.12;

export function Renderer(circuit, theme, {
  colWidth,
  colGap,
  rowHeight,
  rowGap,
  labelGutter = DEFAULT_LABEL_GUTTER,
  // Pixels reserved above row 0 for the column ruler (0 = none).
  headerHeight = 0,
  // Empty columns drawn past the circuit so a blank circuit still shows a grid.
  minColumns = 0,
  emptyHint = null,
  purity = null,
  entropy = null,
  readouts = null, // {p1, bloch, entropy} per row; null draws none and reserves no gutter
  readoutsDeferred = false, // readouts exist but are not computed: reserve the gutter and draw dashes
  readoutGutter = 0,
  currentVirtualColumn = -1,
  breakpoints = [],
  playheadBoundary = null,
  playheadLabel = null,
  rulerHover = null,
  ribbon = null, // {mode, cells}: state ribbon under the grid
  highlightBasis = null, // basis-state index whose 1-bits mark their rows
  selectedCell = null,
  hoverCell = null,
  conflictCells = [],
  selection = null,
  highlights = null,
  rubberBand = null,
  cursor = null, // keyboard cursor cell; may sit one column past the last
  cursorGhost = null, // label of the armed gate, drawn inside the cursor cell
  pastePreview = null, // { column, row, columns, rows } footprint of a pending paste
  scale = 1,
  panX = 0,
  panY = 0,
} = {}) {
  const cw = colWidth !== undefined ? colWidth : DEFAULT_COL_WIDTH;
  const cg = colGap !== undefined ? colGap : DEFAULT_COL_GAP;
  const rh = rowHeight !== undefined ? rowHeight : DEFAULT_ROW_HEIGHT;
  const rg = rowGap !== undefined ? rowGap : DEFAULT_ROW_GAP;
  const lg = labelGutter > 0 ? labelGutter : 0;

  const sx = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const tx = Number.isFinite(panX) ? panX : 0;
  const ty = Number.isFinite(panY) ? panY : 0;

  const txfX = (x) => x * sx + tx;
  const hh = headerHeight > 0 ? headerHeight : 0;
  const txfY = (y) => (y + hh) * sx + ty;
  const txfW = (w) => w * sx;
  const txfH = (h) => h * sx;

  const rows = circuit.numQubits;
  const columns = Math.max(circuit.columns.length, minColumns > 0 ? minColumns : 0, cursor ? cursor.column + 1 : 0);
  const totalHeight = rows * (rh + rg) - rg;
  const ribbonH = ribbon ? ribbonHeight(ribbon.mode, rows, cw) : 0;
  const gridWidth = columns > 0 ? columns * (cw + cg) - cg : 0;
  const gutter = (readouts || readoutsDeferred) && readoutGutter > 0 ? readoutGutter : 0;
  const totalWidth = lg + gridWidth + gutter;

  const gates = [];

  const glowValues = entropy !== null ? entropy : purity;

  const selectedCol = selectedCell && Number.isInteger(selectedCell.column) ? selectedCell.column : null;
  const selectedRow = selectedCell && Number.isInteger(selectedCell.row) ? selectedCell.row : null;
  const hoverCol = hoverCell && Number.isInteger(hoverCell.column) ? hoverCell.column : null;
  const hoverRow = hoverCell && Number.isInteger(hoverCell.row) ? hoverCell.row : null;
  const conflictSet = new Set();
  for (const cell of conflictCells ?? []) {
    if (Number.isInteger(cell.column) && Number.isInteger(cell.row)) {
      conflictSet.add(`${cell.column},${cell.row}`);
    }
  }

  const basisBits = basisBitFlags(highlightBasis, rows);
  for (let q = 0; q < rows; q++) {
    if (basisBits[q]) gates.push({ kind: 'rowGlow', x: txfX(lg), y: txfY(rowY(q, rh, rg)), w: txfW(gridWidth), h: txfH(rh), color: theme.accent, alpha: BASIS_ALPHA });
    gates.push({
      kind: 'label',
      x: txfX(lg - INPUT_LABEL_WIDTH),
      y: txfY(rowY(q, rh, rg) + rh / 2),
      w: 0,
      h: 0,
      target: q,
      text: `q${q}`,
      color: basisBits[q] ? theme.accent : theme.foreground,
      basisBit: basisBits[q],
    });
    gates.push({
      kind: 'inputLabel',
      x: txfX(lg),
      y: txfY(rowY(q, rh, rg) + rh / 2),
      w: 0,
      h: 0,
      target: q,
      text: '|0\u27e9',
      color: theme.textMuted,
    });
  }

  for (let q = 0; q < rows - 1; q++) {
    const sepY = rowY(q, rh, rg) + rh;
    gates.push({ kind: 'rowSeparator', x1: txfX(lg), y1: txfY(sepY), x2: txfX(lg + gridWidth), y2: txfY(sepY), color: theme.rowSeparator });
  }

  for (let c = 0; c < columns - 1; c++) {
    const sepX = lg + columnX(c, cw, cg) + cw;
    gates.push({ kind: 'line', x1: txfX(sepX), y1: txfY(0), x2: txfX(sepX), y2: txfY(totalHeight), color: theme.border });
  }

  if (glowValues) {
    for (let q = 0; q < rows; q++) {
      const sl = glowValues[q] !== undefined ? glowValues[q] : 0;
      const alpha = GLOW_MAX_ALPHA * Math.min(Math.max(sl / MAX_LINEAR_ENTROPY, 0), 1);
      if (alpha > 0) {
        gates.push({
          kind: 'rowGlow',
          x: txfX(lg),
          y: txfY(rowY(q, rh, rg)),
          w: txfW(gridWidth),
          h: txfH(rh),
          color: theme.entropyAccent,
          alpha,
        });
      }
    }
  }

  // The qubit's row line runs behind everything drawn after it.
  if (columns > 0) {
    for (let q = 0; q < rows; q++) {
      const lineY = txfY(rowY(q, rh, rg) + rh / 2);
      gates.push({ kind: 'rowLine', row: q, x1: txfX(lg), y1: lineY, x2: txfX(lg + gridWidth), y2: lineY, color: theme.borderStrong });
    }
  }

  gates.push(...highlightItems({ highlights, lg, cw, cg, rh, rg, hh, gridWidth, totalHeight, txfX, txfY, txfW, txfH, theme }));
  gates.push(...selectionItems({ selection, lg, cw, cg, rh, rg, hh, gridWidth, totalHeight, txfX, txfY, txfW, txfH, theme }));

  for (let c = 0; c < circuit.columns.length; c++) {
    const x = lg + columnX(c, cw, cg);
    const columnGates = circuit.columns[c].gates;
    for (let g = 0; g < columnGates.length; g++) {
      const gate = columnGates[g];
      if (gate.subcircuit !== undefined) {
        emitSubcircuitBox(gates, gate, { x, cw, rh, rg, sx, txfX, txfY, txfW, txfH, selectedCol, selectedRow, hoverCol, hoverRow, conflictSet, theme, c });
        continue;
      }
      const cy = rowY(gate.target, rh, rg) + rh / 2;

      const selected = selectedCol === c && selectedRow === gate.target;
      const hovered = hoverCol === c && hoverRow === gate.target;
      const conflict = conflictSet.has(`${c},${gate.target}`);

      // Family colour outlines and tints the box; selection/hover/conflict states override the outline.
      const family = gateFamilyColor(theme, gate.name);
      let fill = theme.gateFill;
      let stroke = family;
      let tint = family;
      let lineWidth = 1.5;
      if (conflict) {
        fill = theme.danger;
        stroke = theme.danger;
        tint = null;
        lineWidth = 2;
      } else if (selected) {
        fill = theme.gateFill;
        stroke = theme.focus;
        lineWidth = 2.5;
      } else if (hovered) {
        fill = theme.controlHover;
        stroke = theme.accent;
        lineWidth = 2;
      }

      const special = hasSpecialSymbol(gate.name);
      const symbolColor = conflict ? theme.danger : selected ? theme.focus : hovered ? theme.accent : special ? family : theme.foreground;

      if (!special) {
        gates.push({
          kind: 'gate',
          x: txfX(x),
          y: txfY(rowY(gate.target, rh, rg)),
          w: txfW(cw),
          h: txfH(rh),
          gateId: gate.name,
          target: gate.target,
          target2: gate.target2,
          controls: gate.controls,
          color: fill,
          tint,
          stroke,
          cx: txfX(x + cw / 2),
          cy: txfY(cy),
          thetaRad: gate.thetaRad,
          isControlled: gate.controls.length > 0,
          isSwap: gate.name === 'SWAP',
          selected,
          hovered,
          conflict,
          lineWidth,
        });
      }

      if (gate.controls.length > 0) {
        const cx = x + cw / 2;
        for (let k = 0; k < gate.controls.length; k++) {
          const control = gate.controls[k];
          // Symbol gates (CNOT, CZ, ...) connect to their glyph; boxed gates stop at the box edge
          // so the line never strikes through the label.
          const top = rowY(gate.target, rh, rg);
          const endY = special ? cy : (control.row < gate.target ? top : top + rh);
          gates.push({
            kind: 'controlLine',
            x1: txfX(cx),
            y1: txfY(rowY(control.row, rh, rg) + rh / 2),
            x2: txfX(cx),
            y2: txfY(endY),
            color: conflict ? theme.danger : theme.entanglementGlow,
          });
          gates.push({
            kind: 'controlDot',
            x: txfX(cx),
            y: txfY(rowY(control.row, rh, rg) + rh / 2),
            color: conflict ? theme.danger : theme.entanglementGlow,
            control: control,
            on: control.on !== false,
          });
        }
      }

      if (gate.name === 'CNOT') {
        gates.push({
          kind: 'targetCircle',
          x: txfX(x + cw / 2),
          y: txfY(cy),
          gateId: gate.name,
          color: symbolColor,
        });
      }
      if (gate.name === 'CZ') {
        gates.push({
          kind: 'czPhase',
          x: txfX(x + cw / 2),
          y: txfY(cy),
          color: symbolColor,
        });
      }
      if (gate.name === 'Toffoli') {
        gates.push({
          kind: 'targetCircle',
          x: txfX(x + cw / 2),
          y: txfY(cy),
          gateId: gate.name,
          color: symbolColor,
        });
      }

      if (gate.name === 'SWAP') {
        if (Number.isInteger(gate.target2)) {
          gates.push({
            kind: 'swapLine',
            x1: txfX(x + cw / 2),
            y1: txfY(rowY(gate.target, rh, rg) + rh / 2),
            x2: txfX(x + cw / 2),
            y2: txfY(rowY(gate.target2, rh, rg) + rh / 2),
            color: symbolColor,
          });
        }
        const swapRows = Number.isInteger(gate.target2) ? [gate.target, gate.target2] : [gate.target];
        for (const swapRow of swapRows) {
          const swapY = rowY(swapRow, rh, rg) + rh / 2;
          gates.push({
            kind: 'swapCross',
            x1: txfX(x + cw / 2 - 6),
            y1: txfY(swapY - 6),
            x2: txfX(x + cw / 2 + 6),
            y2: txfY(swapY + 6),
            color: symbolColor,
          });
          gates.push({
            kind: 'swapCross',
            x1: txfX(x + cw / 2 - 6),
            y1: txfY(swapY + 6),
            x2: txfX(x + cw / 2 + 6),
            y2: txfY(swapY - 6),
            color: symbolColor,
          });
        }
      }
    }
  }

  gates.push(...cursorItems({ cursor, ghost: cursorGhost, pastePreview, lg, cw, cg, rh, rg, txfX, txfY, txfW, txfH, theme }));
  if (gutter > 0) gates.push(...readoutItems({ readouts, rows, x0: lg + gridWidth + 12, rh, rg, txfX, txfY, txfW, theme }));

  if (ribbonH > 0) gates.push(...ribbonItems({ ...ribbon, rows, lg, cw, cg, top: totalHeight, txfX, txfY, txfW, theme }));
  const geom = { columns, lg, cw, cg, hh, totalHeight, txfX, txfY, txfW, txfH, theme };
  gates.push(...playheadItems({ boundary: playheadBoundary, label: playheadLabel, ...geom }));

  // Ruler and markers are drawn last so gate boxes never cover them.
  gates.push(...rulerItems({
    hoverColumn: rulerHover, columns, breakpoints, currentColumn: currentVirtualColumn, lg, cw, cg, hh, totalHeight, txfX, txfY, txfW, txfH, theme,
  }));

  const hasGates = circuit.columns.some((column) => column.gates.length > 0);
  if (emptyHint && !hasGates && columns > 0) {
    gates.push(emptyHintItem({ text: emptyHint, lg, gridWidth, totalHeight, txfX, txfY, theme }));
  }

  const band = rubberBandItem({ rect: rubberBand, txfX, txfY, txfW, txfH, hh, theme });
  if (band) gates.push(band);

  return {
    gates,
    rows,
    columns,
    labelGutter: lg,
    rects: {
      colWidth: cw,
      colGap: cg,
      rowHeight: rh,
      rowGap: rg,
      labelGutter: lg,
      totalWidth: txfW(totalWidth),
      totalHeight: txfH(totalHeight + ribbonH + hh),
      headerHeight: txfH(hh),
      scale: sx,
      panX: tx,
      panY: ty,
    },
  };
}

const PIN_LENGTH = 8;

// One box across every covered row plus a pin stub at each row centre, left and right.
function emitSubcircuitBox(out, gate, k) {
  const { x, cw, rh, rg, txfX, txfY, txfW, txfH, theme, c } = k;
  const rows = gate.rows;
  const top = rowY(gate.target, rh, rg);
  const height = rowY(gate.target + gate.rowSpan - 1, rh, rg) + rh - top;
  const covers = (col, row) => col === c && row !== null && rows.includes(row);
  const selected = covers(k.selectedCol, k.selectedRow);
  const hovered = covers(k.hoverCol, k.hoverRow);
  const conflict = rows.some((r) => k.conflictSet.has(`${c},${r}`));
  const family = gateFamilyColor(theme, gate.subcircuit, true);
  const stroke = conflict ? theme.danger : selected ? theme.focus : hovered ? theme.accent : family;
  out.push({
    kind: 'subcircuitBox',
    x: txfX(x),
    y: txfY(top),
    w: txfW(cw),
    h: txfH(height),
    subcircuit: gate.subcircuit,
    label: gate.subcircuit,
    target: gate.target,
    rowSpan: gate.rowSpan,
    cx: txfX(x + cw / 2),
    cy: txfY(top + height / 2),
    color: conflict ? theme.danger : hovered ? theme.controlHover : theme.gateFill,
    tint: conflict ? null : family,
    stroke,
    lineWidth: conflict || selected || hovered ? 2.5 : 1.5,
    selected,
    hovered,
    conflict,
  });
  for (const row of rows) {
    const py = txfY(rowY(row, rh, rg) + rh / 2);
    out.push({ kind: 'subcircuitPin', side: 'left', row, x1: txfX(x - PIN_LENGTH), y1: py, x2: txfX(x), y2: py, color: stroke });
    out.push({ kind: 'subcircuitPin', side: 'right', row, x1: txfX(x + cw), y1: py, x2: txfX(x + cw + PIN_LENGTH), y2: py, color: stroke });
  }
}
