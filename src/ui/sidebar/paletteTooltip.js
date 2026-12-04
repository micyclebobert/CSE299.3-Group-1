// =============================================================================
// src/ui/sidebar/paletteTooltip.js
// -----------------------------------------------------------------------------
// Multi-line hover text for a gate palette button: full gate name, what it does,
// its effect on |0> and |1>, the rows it uses, the default angle and how to place
// it. Subcircuit entries list their gate sequence instead. Pure; no DOM. Gate
// metadata is the table injected from gates/ through _main.js (may be absent).
// =============================================================================

const PLACE_HINT = 'Drag onto the grid, or click to arm and click a cell (Shift+click keeps it armed)';
const MAX_SEQUENCE_COLUMNS = 6;

// Angles that are a multiple of π/4 read as π fractions; anything else in radians.
export function formatAngle(rad) {
  const quarters = (rad * 4) / Math.PI;
  const rounded = Math.round(quarters);
  if (Math.abs(quarters - rounded) > 1e-9) return `${rad.toFixed(3)} rad`;
  if (rounded === 0) return '0';
  const sign = rounded < 0 ? '-' : '';
  const n = Math.abs(rounded);
  const g = n % 4 === 0 ? 4 : n % 2 === 0 ? 2 : 1;
  const num = n / g;
  const den = 4 / g;
  const head = num === 1 ? 'π' : `${num}π`;
  return `${sign}${den === 1 ? head : `${head}/${den}`}`;
}

function rowsLine(entry) {
  if (entry.target2) return `Uses ${entry.arity} rows: both are swapped targets`;
  if (entry.controls > 0) {
    const ctl = entry.controls === 1 ? '1 control' : `${entry.controls} controls`;
    return `Uses ${entry.arity} rows: ${ctl} + 1 target (controls can be flipped to anti-controls in Details)`;
  }
  return entry.arity === 1 ? 'Uses 1 row' : `Uses ${entry.arity} rows`;
}

function gateWords(gate) {
  if (gate.subcircuit !== undefined) return `[${gate.subcircuit}] ${gate.target}–${gate.target + gate.rowSpan - 1}`;
  const theta = Number.isFinite(gate.thetaRad) ? `(${formatAngle(gate.thetaRad)})` : '';
  if (Number.isInteger(gate.target2)) return `${gate.name}${theta} ${gate.target}↔${gate.target2}`;
  const controls = Array.isArray(gate.controls) ? gate.controls : [];
  if (controls.length === 0) return `${gate.name}${theta} ${gate.target}`;
  const from = controls.map((c) => (c.on === false ? `○${c.row}` : `${c.row}`)).join(',');
  return `${gate.name}${theta} ${from}→${gate.target}`;
}

// Short left-to-right gate sequence of a circuit, e.g. "H 0 → CNOT 0→1".
export function circuitSequence(circuit) {
  const columns = circuit && Array.isArray(circuit.columns) ? circuit.columns.filter((c) => c.gates.length > 0) : [];
  if (columns.length === 0) return 'empty';
  const shown = columns.slice(0, MAX_SEQUENCE_COLUMNS).map((c) => c.gates.map(gateWords).join(', '));
  const extra = columns.length - shown.length;
  return shown.join(' → ') + (extra > 0 ? ` → … (+${extra} more column${extra === 1 ? '' : 's'})` : '');
}

function subcircuitTooltip(entry) {
  const rows = `${entry.arity} row${entry.arity === 1 ? '' : 's'}`;
  if (entry.disabled) return `${entry.label}\nUnavailable here: it would contain the subcircuit being edited`;
  const kind = entry.builtin ? 'Built-in subcircuit' : entry.user ? 'Saved subcircuit' : 'Subcircuit';
  const lines = [`${entry.label} — ${kind} (${rows})`, 'Places one box that spans all of its rows'];
  if (entry.circuit) lines.push(`Rows numbered from the box's top row: ${circuitSequence(entry.circuit)}`);
  lines.push(PLACE_HINT);
  if (entry.builtin) lines.push('Double-click to edit a copy');
  if (entry.user) lines.push('Double-click to edit · right-click or Delete to delete');
  return lines.join('\n');
}

export function paletteTooltip(entry, gateInfo = null) {
  if (!entry) return '';
  if (entry.subcircuit) return subcircuitTooltip(entry);
  const info = gateInfo && Object.prototype.hasOwnProperty.call(gateInfo, entry.name) ? gateInfo[entry.name] : null;
  const name = info ? info.fullName : entry.label;
  const hasLabel = name.split(/[^A-Za-z0-9]+/).includes(entry.label);
  const lines = [hasLabel ? name : `${name} (${entry.label})`];
  if (info) {
    lines.push(info.summary);
    if (info.onZero) lines.push(`  ${info.onZero}`);
    if (info.onOne) lines.push(`  ${info.onOne}`);
  }
  lines.push(rowsLine(entry));
  if (entry.parameterized && Number.isFinite(entry.defaultTheta)) {
    lines.push(`Angle θ starts at ${formatAngle(entry.defaultTheta)}; change it in the Details panel after placing`);
  }
  lines.push(PLACE_HINT);
  return lines.join('\n');
}
