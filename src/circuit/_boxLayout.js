// =============================================================================
// src/circuit/_boxLayout.js
// -----------------------------------------------------------------------------
// Pure placement rules for subcircuit boxes on the column grid.
//
// A box's width W is the number of execution steps (virtual columns) its
// definition runs, computed against the ROOT table so nested changes count.
//   * Collapsed (mini) box: one grid column. When W > 1 the column is widened
//     to W steps, so it must hold nothing else and must not sit inside an
//     expanded box's span.
//   * Expanded (long) box: covers grid columns c .. c+W-1 on its rows; inner
//     step k runs at grid column c+k. No other gate may use those rows in
//     columns c+1 .. c+W-1. Other rows stay free for gates that run in parallel.
// Spans may run past the last stored column (missing columns count as empty).
// `columns` is a GateColumn[]; `widthOf(name)` comes from widthTable().
// =============================================================================

const isBox = (gate) => gate.subcircuit !== undefined;

// name -> step count for every definition in `defs` (name -> { columns }). Unknown names and
// cycles count as 1 step; Circuit validation reports them separately.
export function widthTable(defs) {
  const memo = new Map();
  const visiting = new Set();
  const widthOf = (name) => {
    if (memo.has(name)) return memo.get(name);
    const def = defs[name];
    if (!def || visiting.has(name)) return 1;
    visiting.add(name);
    const width = scheduleWidth(def.columns, widthOf);
    visiting.delete(name);
    memo.set(name, width);
    return width;
  };
  return widthOf;
}

// Grid columns a gate covers: an expanded box its full width (at least 1), everything else 1.
export function boxSpan(gate, widthOf) {
  return isBox(gate) && gate.expanded ? Math.max(1, widthOf(gate.subcircuit)) : 1;
}

// True for a collapsed box that runs more than one step (its column must be exclusive).
export function isWideCollapsed(gate, widthOf) {
  return isBox(gate) && !gate.expanded && widthOf(gate.subcircuit) > 1;
}

// Number of grid columns the layout needs: stored columns or the end of the last span.
export function gridExtent(columns, widthOf) {
  let end = columns.length;
  columns.forEach((column, c) => {
    for (const gate of column.gates) end = Math.max(end, c + boxSpan(gate, widthOf));
  });
  return end;
}

// cover[c] lists { column, gate } for every expanded box whose span reaches column c past its anchor.
export function spanCover(columns, widthOf) {
  const cover = Array.from({ length: gridExtent(columns, widthOf) }, () => []);
  columns.forEach((column, c) => {
    for (const gate of column.gates) {
      const span = boxSpan(gate, widthOf);
      for (let k = 1; k < span; k++) cover[c + k].push({ column: c, gate });
    }
  });
  return cover;
}

// Execution steps per grid column: 0 for an empty uncovered column, W for a wide collapsed box, else 1.
export function columnWidths(columns, widthOf) {
  return spanCover(columns, widthOf).map((covering, c) => {
    const gates = columns[c] ? columns[c].gates : [];
    if (gates.length === 0) return covering.length > 0 ? 1 : 0;
    let width = 1;
    for (const gate of gates) if (isBox(gate) && !gate.expanded) width = Math.max(width, widthOf(gate.subcircuit));
    return width;
  });
}

export function scheduleWidth(columns, widthOf) {
  return columnWidths(columns, widthOf).reduce((sum, w) => sum + w, 0);
}

/**
 * Every placement conflict, sorted by owner column then other column:
 *   { kind: 'span',   owner (expanded box), ownerColumn, other (gate on its rows), otherColumn, rows }
 *   { kind: 'shared', owner (wide collapsed box), ownerColumn, other (gate in the same column), otherColumn, rows }
 *   { kind: 'inSpan', owner (expanded box), ownerColumn, other (wide collapsed box inside its span), otherColumn, rows: [] }
 */
export function layoutConflicts(columns, widthOf) {
  const out = [];
  const cover = spanCover(columns, widthOf);
  columns.forEach((column, c) => {
    for (const gate of column.gates) {
      if (!isWideCollapsed(gate, widthOf)) continue;
      for (const other of column.gates) {
        if (other !== gate) out.push({ kind: 'shared', owner: gate, ownerColumn: c, other, otherColumn: c, rows: [...new Set(other.rows)] });
      }
      for (const s of cover[c]) out.push({ kind: 'inSpan', owner: s.gate, ownerColumn: s.column, other: gate, otherColumn: c, rows: [] });
    }
  });
  cover.forEach((covering, c) => {
    const gates = columns[c] ? columns[c].gates : [];
    for (const s of covering) {
      const rows = new Set(s.gate.rows);
      for (const other of gates) {
        const hit = [...new Set(other.rows.filter((r) => rows.has(r)))];
        if (hit.length > 0) out.push({ kind: 'span', owner: s.gate, ownerColumn: s.column, other, otherColumn: c, rows: hit });
      }
    }
  });
  return out.sort((a, b) => a.ownerColumn - b.ownerColumn || a.otherColumn - b.otherColumn);
}

// Rows a new gate cannot use in grid column `column`: rows of gates there, rows covered by an
// expanded span, and every row when the column holds a wide collapsed box.
export function blockedRows(columns, widthOf, column, numQubits) {
  const used = new Set();
  const gates = columns[column] ? columns[column].gates : [];
  for (const gate of gates) for (const r of gate.rows) used.add(r);
  if (gates.some((g) => isWideCollapsed(g, widthOf))) for (let r = 0; r < numQubits; r++) used.add(r);
  const cover = spanCover(columns, widthOf);
  for (const s of cover[column] ?? []) for (const r of s.gate.rows) used.add(r);
  return used;
}

// The gate drawn at (column, row): one in that column using the row, or an expanded box whose
// span covers the cell. -> { gate, column (its anchor) } or null.
export function gateAtCell(columns, widthOf, column, row) {
  const own = columns[column] ? columns[column].gates : [];
  for (const gate of own) {
    const hit = isBox(gate) ? gate.rows.includes(row) : gate.target === row;
    if (hit) return { gate, column };
  }
  const cover = spanCover(columns, widthOf);
  for (const s of cover[column] ?? []) if (s.gate.rows.includes(row)) return { gate: s.gate, column: s.column };
  return null;
}

// Every expanded box whose span strictly contains grid position `at` (c < at <= c + span - 1).
export function spansAcross(columns, widthOf, at) {
  const out = [];
  columns.forEach((column, c) => {
    for (const gate of column.gates) {
      const span = boxSpan(gate, widthOf);
      if (span > 1 && c < at && at <= c + span - 1) out.push({ gate, column: c, span });
    }
  });
  return out;
}

const label = (gate) => `'${gate.name}'`;
const rowList = (rows) => rows.map((r) => `q${r}`).join(', ');

// One plain sentence per conflict (columns 1-based, as the ruler shows them).
export function describeConflict(conflict, widthOf) {
  const { kind, owner, ownerColumn, other, otherColumn, rows } = conflict;
  const w = widthOf(owner.subcircuit);
  if (kind === 'span') {
    return `Expanded ${label(owner)} covers columns ${ownerColumn + 1}–${ownerColumn + w} on ${rowList(owner.rows)}, `
      + `but ${label(other)} uses ${rowList(rows)} at column ${otherColumn + 1}.`;
  }
  if (kind === 'shared') {
    return `Collapsed ${label(owner)} runs ${w} steps, so column ${ownerColumn + 1} must hold nothing else, `
      + `but ${label(other)} is there on ${rowList(rows)}.`;
  }
  return `Collapsed ${label(other)} runs ${widthOf(other.subcircuit)} steps and cannot sit at column ${otherColumn + 1}, `
    + `inside expanded ${label(owner)} (columns ${ownerColumn + 1}–${ownerColumn + w}).`;
}
