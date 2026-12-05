// =============================================================================
// src/editor/_structurePlans.js
// -----------------------------------------------------------------------------
// Pure planners for column and row edits (see _planKit.js for the plan shape).
// An edit blocked by sub-circuits either offers validated resolutions or is
// restricted with an explanation. Columns in text are 1-based, rows are q-labels.
// =============================================================================

import { gridExtent, layoutConflicts, spansAcross, widthTable, boxSpan } from '../circuit/_boxLayout.js';
import { insertEmptyColumn, removeGates, shiftRepair, unequipRepair } from '../circuit/_layoutRepair.js';
import { removeRowAt, insertRowAt } from '../circuit/_circuitEdits.js';
import {
  plural, rowRange, columnRange, boxRows, nameList, tryColumns, okPlan, restricted, option, obstructed,
  conflictLines, repaired, describeShift,
} from './_planKit.js';

const isBox = (gate) => gate.subcircuit !== undefined;

// ---------------------------------------------------------------------------
// Insert column
// ---------------------------------------------------------------------------

// Where an insertion point lands when pushed out of every span that contains it.
function slideColumn(columns, widthOf, at, direction) {
  let p = at;
  for (;;) {
    const across = spansAcross(columns, widthOf, p);
    if (across.length === 0) return p;
    p = direction > 0 ? Math.max(...across.map((s) => s.column + s.span)) : Math.min(...across.map((s) => s.column));
  }
}

export function planInsertColumn(circuit, at) {
  const title = 'Insert column';
  if (!Number.isInteger(at) || at < 0) return restricted(title, `Cannot insert a column at position ${at}.`);
  const widthOf = widthTable(circuit.subcircuits);
  const make = (p) => tryColumns(circuit, insertEmptyColumn(circuit.columns, p));
  const done = (p) => `Inserted column ${p + 1}.`;
  const across = spansAcross(circuit.columns, widthOf, at);
  if (across.length === 0) {
    const next = make(at);
    return next ? okPlan(next, done(at), { at }) : restricted(title, `Cannot insert a column at position ${at + 1}.`);
  }
  const names = nameList(across.map((s) => s.gate));
  const conflicts = across.map((s) => `Column ${at + 1} would fall inside expanded '${s.gate.subcircuit}' `
    + `(${columnRange(s.column, s.column + s.span - 1)} on ${boxRows(s.gate)}).`);
  const options = [];
  const seen = new Set();
  const add = (id, label, detail, p, message) => {
    if (seen.has(p)) return;
    seen.add(p);
    options.push(option(id, label, detail, make(p), message, { at: p }));
  };
  const rows = [...new Set(across.map((s) => boxRows(s.gate)))].join(', ');
  add('here', `Insert here, inside ${names}`, `The new column stays blocked on ${rows}: no gate can use those rows in it.`, at, done(at));
  const after = slideColumn(circuit.columns, widthOf, at, 1);
  add('after', `Insert after ${names}`, `Insert at column ${after + 1}, just past the end of the sub-circuit.`, after, done(after));
  const before = slideColumn(circuit.columns, widthOf, at, -1);
  add('before', `Insert before ${names}`, `Insert at column ${before + 1}, just before the sub-circuit starts.`, before, done(before));
  return obstructed(title, `Column ${at + 1} is inside expanded ${names}.`, conflicts, options);
}

// ---------------------------------------------------------------------------
// Delete columns
// ---------------------------------------------------------------------------

export function planDeleteColumns(circuit, c0, c1) {
  const title = 'Delete columns';
  if (![c0, c1].every(Number.isInteger) || c0 < 0 || c0 > c1) return restricted(title, `Cannot delete columns ${c0 + 1}–${c1 + 1}.`);
  const widthOf = widthTable(circuit.subcircuits);
  const cols = circuit.columns;
  const last = Math.min(c1, gridExtent(cols, widthOf) - 1);
  if (c0 > last) return restricted(title, `There is no column ${c0 + 1} to delete.`);
  const kept = cols.filter((_, c) => c < c0 || c > last);
  const range = columnRange(c0, last);
  const covering = [];
  const anchored = [];
  cols.forEach((column, c) => {
    for (const gate of column.gates) {
      if (isBox(gate) && c >= c0 && c <= last) anchored.push({ gate, column: c });
      const span = boxSpan(gate, widthOf);
      if (c < c0 && span > 1 && c + span - 1 >= c0) covering.push({ gate, column: c, span });
    }
  });
  if (kept.length === cols.length) {
    const tail = covering.length > 0 ? ` They only exist because expanded ${nameList(covering.map((s) => s.gate))} reaches them; collapse it or move it to shorten the circuit.` : '';
    return restricted(title, `${range} hold no gates and cannot be deleted.${tail}`);
  }
  const deleting = `Delete ${plural(last - c0 + 1, 'column')} (${range})`;
  const conflicts = anchored.map((a) => `Column ${a.column + 1} holds sub-circuit '${a.gate.subcircuit}' on ${boxRows(a.gate)}; deleting the column deletes it.`);
  const anchoredText = anchored.length > 0 ? ` and sub-circuit ${nameList(anchored.map((a) => a.gate))}` : '';
  const direct = layoutConflicts(kept, widthOf).length === 0 ? tryColumns(circuit, kept) : null;
  if (direct) {
    const message = `Deleted ${range}${anchoredText}.`;
    if (anchored.length === 0) return okPlan(direct, message);
    return obstructed(title, `${range} contain sub-circuit ${nameList(anchored.map((a) => a.gate))}.`, conflicts,
      [option('delete', `${deleting}${anchoredText}`, `The sub-circuit instance${anchored.length === 1 ? '' : 's'} will be removed from the circuit.`, direct, message)]);
  }
  const reaching = covering.map((s) => s.gate);
  const group = new Set(reaching);
  const names = nameList(reaching);
  const lines = conflictLines(kept, widthOf).map((l) => `Without further changes: ${l}`);
  const keep = repaired(circuit, kept, shiftRepair, group);
  const remove = repaired(circuit, kept, unequipRepair, group);
  const keepDetail = keep && `${deleting}${anchoredText}. Expanded ${names} keeps its full width; ${describeShift(keep.log) || 'later gates move right'}.`;
  const removeDetail = remove && `${deleting}${anchoredText}, and also remove ${nameList(remove.removed)}, which no longer fit.`;
  return obstructed(title, `Deleting ${range} would shorten the room expanded ${names} needs.`, [...conflicts, ...lines], [
    option('keep', `Delete, keep ${names} at full width`, keepDetail, keep && keep.circuit, `Deleted ${range}; kept ${names} at full width.`),
    option('remove', `Delete, remove ${names} too`, removeDetail, remove && remove.circuit, `Deleted ${range} and removed ${remove ? nameList(remove.removed) : names}.`),
  ]);
}

// ---------------------------------------------------------------------------
// Insert row
// ---------------------------------------------------------------------------

function boxesAcrossRow(columns, at) {
  const out = [];
  columns.forEach((column, c) => {
    for (const gate of column.gates) {
      if (isBox(gate) && gate.target < at && at < gate.target + gate.rowSpan) out.push({ gate, column: c });
    }
  });
  return out;
}

function slideRow(columns, at, direction) {
  let p = at;
  for (;;) {
    const across = boxesAcrossRow(columns, p);
    if (across.length === 0) return p;
    p = direction > 0 ? Math.max(...across.map((b) => b.gate.target + b.gate.rowSpan)) : Math.min(...across.map((b) => b.gate.target));
  }
}

export function planInsertRow(circuit, at) {
  const title = 'Insert qubit row';
  if (!Number.isInteger(at) || at < 0 || at > circuit.numQubits) return restricted(title, `Cannot insert a qubit row at position ${at}.`);
  const make = (p) => { try { return insertRowAt(circuit, p); } catch { return null; } };
  const done = (p) => `Inserted qubit row q${p}.`;
  const across = boxesAcrossRow(circuit.columns, at);
  if (across.length === 0) {
    const next = make(at);
    return next ? okPlan(next, done(at), { at }) : restricted(title, `Cannot insert a qubit row at q${at}.`);
  }
  const names = nameList(across.map((b) => b.gate));
  const seen = new Set();
  const conflicts = across.filter((b) => !seen.has(`${b.gate.subcircuit}${b.gate.target}${b.column}`) && seen.add(`${b.gate.subcircuit}${b.gate.target}${b.column}`))
    .map((b) => `Sub-circuit '${b.gate.subcircuit}' (column ${b.column + 1}) covers ${boxRows(b.gate)}; a row cannot be inserted inside it.`);
  const above = slideRow(circuit.columns, at, -1);
  const below = slideRow(circuit.columns, at, 1);
  return obstructed(title, `Row q${at} is inside sub-circuit ${names}, which cannot be split.`, conflicts, [
    option('above', `Insert above ${names}`, `Insert the row at q${above}, above the sub-circuit.`, make(above), done(above), { at: above }),
    option('below', `Insert below ${names}`, `Insert the row at q${below}, below the sub-circuit.`, make(below), done(below), { at: below }),
  ]);
}

// ---------------------------------------------------------------------------
// Delete rows
// ---------------------------------------------------------------------------

export function planDeleteRows(circuit, r0, r1) {
  const title = 'Delete qubit rows';
  if (![r0, r1].every(Number.isInteger) || r0 < 0 || r0 > r1 || r0 >= circuit.numQubits) return restricted(title, `Cannot delete qubit rows q${r0}–q${r1}.`);
  const last = Math.min(r1, circuit.numQubits - 1);
  const count = last - r0 + 1;
  const range = rowRange(r0, last);
  if (count >= circuit.numQubits) return restricted(title, 'A circuit needs at least one qubit row, so not every row can be deleted.');
  const doomed = new Set();
  const lines = [];
  let plain = 0;
  const boxes = [];
  circuit.columns.forEach((column, c) => {
    for (const gate of column.gates) {
      if (!gate.rows.some((r) => r >= r0 && r <= last)) continue;
      doomed.add(gate);
      if (isBox(gate)) { boxes.push(`'${gate.subcircuit}' (column ${c + 1})`); lines.push(`Column ${c + 1}: sub-circuit '${gate.subcircuit}' uses ${boxRows(gate)}.`); }
      else { plain += 1; lines.push(`Column ${c + 1}: ${gate.name} uses ${rowRange(Math.min(...gate.rows), Math.max(...gate.rows))}.`); }
    }
  });
  let next = null;
  try {
    next = circuit.withColumns(removeGates(circuit.columns, doomed));
    for (let r = last; r >= r0; r--) next = removeRowAt(next, r);
  } catch {
    next = null;
  }
  const done = `Deleted ${range}${doomed.size > 0 ? ` and ${plural(doomed.size, 'gate')}` : ''}.`;
  if (doomed.size === 0) return next ? okPlan(next, done) : restricted(title, `Cannot delete ${range}.`);
  const parts = [];
  if (plain > 0) parts.push(plural(plain, 'gate'));
  if (boxes.length > 0) parts.push(`${plural(boxes.length, 'sub-circuit instance')} ${boxes.join(', ')}`);
  return obstructed(title, `${range} ${count === 1 ? 'is' : 'are'} used by ${parts.join(' and ')}.`, lines, [
    option('delete', `Delete ${plural(count, 'row')} (${range}) and ${parts.join(' and ')}`, 'Everything that touches the deleted rows is removed; rows below renumber.', next, done),
  ]);
}
