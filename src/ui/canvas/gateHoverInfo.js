// =============================================================================
// src/ui/canvas/gateHoverInfo.js
// -----------------------------------------------------------------------------
// Pure lookup for the canvas hover card: full gate name with its short label,
// one-line description, effect on |0> / |1>, where the gate sits, the angle for
// parameterized gates and an interaction hint. Gate metadata is the table
// injected from gates/ through _main.js; without it only the bare gate name is
// shown. `context` = { column, subcircuits } is optional. No DOM.
// =============================================================================

import { formatPhase } from '../details/formatComplex.js';
import { widthTable } from '../../circuit/_boxLayout.js';

export const GATE_HINT = 'Click to select · drag to move · Alt+click a row in its column to edit controls · right-click for actions · Delete removes';

// "θ = π/2 = 1.571 rad (90.0°)"; plain angles omit the fraction.
export function formatTheta(thetaRad) {
  const exact = formatPhase(thetaRad);
  const rad = thetaRad.toFixed(3);
  const deg = ((thetaRad * 180) / Math.PI).toFixed(1);
  return exact.endsWith(' rad') ? `θ = ${rad} rad (${deg}°)` : `θ = ${exact} = ${rad} rad (${deg}°)`;
}

const rowsOf = (gate) => (Array.isArray(gate.rows) && gate.rows.length ? gate.rows : [gate.target]);

function placement(gate, context) {
  const parts = [];
  if (context && Number.isInteger(context.column)) parts.push(`Column ${context.column + 1}`);
  if (Number.isInteger(gate.target)) parts.push(`target row ${gate.target}`);
  if (Number.isInteger(gate.target2)) parts.push(`second target row ${gate.target2} (swapped with row ${gate.target})`);
  const controls = Array.isArray(gate.controls) ? gate.controls : [];
  const on = controls.filter((c) => c.on !== false).map((c) => `●${c.row}`);
  const off = controls.filter((c) => c.on === false).map((c) => `○${c.row}`);
  if (on.length || off.length) parts.push(`controls ${[...on, ...off].join(' ')} (● needs |1⟩, ○ needs |0⟩)`);
  return parts.length ? parts.join(', ') : null;
}

// "Collapsed: runs 3 steps in one column (expand to place gates beside it)" / "Expanded across 3 columns".
export function boxModeLine(gate, subcircuits) {
  const w = widthTable(subcircuits ?? {})(gate.subcircuit);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (gate.expanded) return `Expanded across ${plural(w, 'column')}`;
  return w > 1 ? `Collapsed: runs ${w} steps in one column (expand to place gates beside it)` : 'Collapsed: runs 1 step in one column';
}

function subcircuitInfo(gate, context) {
  const rows = rowsOf(gate);
  const span = Number.isInteger(gate.rowSpan) ? gate.rowSpan : rows.length;
  const def = context && context.subcircuits ? context.subcircuits[gate.subcircuit] : null;
  const lines = [`Rows ${rows[0]}–${rows[rows.length - 1]} (${span} ${span === 1 ? 'row' : 'rows'})`];
  if (def && Array.isArray(def.columns)) lines.push(`${def.columns.length} inner ${def.columns.length === 1 ? 'column' : 'columns'}`);
  lines.push(boxModeLine(gate, context ? context.subcircuits : null));
  if (context && Number.isInteger(context.column)) lines.unshift(`Column ${context.column + 1}`);
  return { title: `Subcircuit ${gate.subcircuit}`, description: 'A saved circuit placed as one box.', theta: null, lines, hint: GATE_HINT };
}

export function gateHoverInfo(gate, info = null, context = null) {
  if (!gate) return null;
  if (gate.subcircuit !== undefined) return subcircuitInfo(gate, context);
  const entry = info && Object.prototype.hasOwnProperty.call(info, gate.name) ? info[gate.name] : null;
  const theta = Number.isFinite(gate.thetaRad) ? gate.thetaRad : null;
  const lines = [];
  if (entry && entry.onZero && entry.onOne) lines.push(entry.onZero, entry.onOne);
  const where = placement(gate, context);
  if (where) lines.push(where);
  const name = String(gate.name);
  return {
    title: entry ? (entry.fullName === name ? name : `${entry.fullName} (${name})`) : name,
    description: entry ? entry.summary : 'Custom gate.',
    theta,
    lines,
    hint: GATE_HINT,
  };
}
