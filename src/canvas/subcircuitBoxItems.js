// =============================================================================
// src/canvas/subcircuitBoxItems.js
// -----------------------------------------------------------------------------
// Draw items for one subcircuit box: the box, its mode cue, and the row pins.
// =============================================================================

import { rowY } from '../editor/_Layout.js';
import { gateFamilyColor } from './gateFamily.js';
import { boxSpan } from '../circuit/_boxLayout.js';

const PIN_LENGTH = 8;

// One box across every covered row (and, when expanded, every covered column) plus a pin stub at
// each row centre, left and right. A collapsed multi-step box carries a "W steps" badge; an
// expanded one carries dashed step separators at each covered column boundary.
export function subcircuitBoxItems(gate, k) {
  const out = [];
  const { x, cw, cg, widthOf, rh, rg, txfX, txfY, txfW, txfH, theme, c } = k;
  const rows = gate.rows;
  const span = boxSpan(gate, widthOf);
  const steps = widthOf(gate.subcircuit);
  const expanded = gate.expanded === true;
  const width = span * (cw + cg) - cg;
  const top = rowY(gate.target, rh, rg);
  const height = rowY(gate.target + gate.rowSpan - 1, rh, rg) + rh - top;
  const covers = (col, row) => col !== null && col >= c && col < c + span && row !== null && rows.includes(row);
  const selected = covers(k.selectedCol, k.selectedRow);
  const hovered = covers(k.hoverCol, k.hoverRow);
  let conflict = false;
  for (let s = 0; s < span; s++) for (const r of rows) if (k.conflictSet.has(`${c + s},${r}`)) conflict = true;
  const family = gateFamilyColor(theme, gate.subcircuit, true);
  const stroke = conflict ? theme.danger : selected ? theme.focus : hovered ? theme.accent : family;
  const stepSeparators = [];
  for (let s = 1; s < span; s++) stepSeparators.push(txfX(x + s * (cw + cg) - cg / 2));
  out.push({
    kind: 'subcircuitBox',
    x: txfX(x),
    y: txfY(top),
    w: txfW(width),
    h: txfH(height),
    subcircuit: gate.subcircuit,
    label: gate.subcircuit,
    target: gate.target,
    rowSpan: gate.rowSpan,
    expanded,
    span,
    steps,
    badge: expanded ? '\u21e5' : steps > 1 ? `${steps} steps` : null,
    badgeColor: theme.textMuted,
    stepSeparators,
    cx: txfX(x + width / 2),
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
    out.push({ kind: 'subcircuitPin', side: 'right', row, x1: txfX(x + width), y1: py, x2: txfX(x + width + PIN_LENGTH), y2: py, color: stroke });
  }
  return out;
}
