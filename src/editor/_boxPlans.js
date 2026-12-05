// =============================================================================
// src/editor/_boxPlans.js
// -----------------------------------------------------------------------------
// Pure planners for expanding and collapsing sub-circuit boxes (plan shape in
// _planKit.js). Expanding may need room (shift / remove what is in the way);
// collapsing a wide box may need a column of its own (isolate / remove).
// =============================================================================

import { gateAtCell, layoutConflicts, spansAcross, widthTable } from '../circuit/_boxLayout.js';
import {
  insertEmptyColumn, removeBlockingRepair, replaceGateIn, shiftRepair, withExpanded,
} from '../circuit/_layoutRepair.js';
import { GateColumn } from '../circuit/GateColumn.js';
import {
  plural, nameList, tryColumns, okPlan, restricted, option, obstructed, conflictLines, repaired, describeShift,
} from './_planKit.js';

const removedText = (gates) => `${plural(gates.length, 'gate')} (${nameList(gates)})`;

// Takes `gate` (already collapsed) out of grid column `a` and puts it alone in a new column, at `a`
// or, when that point is inside another expanded span, just past the end of that span.
function isolateBox(columns, widthOf, a, gate) {
  const base = columns.map((col, c) => (c !== a ? col : new GateColumn({ gates: col.gates.filter((g) => g !== gate) })));
  let p = a;
  for (;;) {
    const across = spansAcross(base, widthOf, p);
    if (across.length === 0) break;
    p = Math.max(...across.map((s) => s.column + s.span));
  }
  const next = insertEmptyColumn(base, p);
  next[p] = new GateColumn({ gates: [gate] });
  return { columns: next, column: p };
}

export function planSetExpanded(circuit, column, row, expanded) {
  const verb = expanded ? 'Expand' : 'Collapse';
  const title = `${verb} sub-circuit`;
  const widthOf = widthTable(circuit.subcircuits);
  const hit = gateAtCell(circuit.columns, widthOf, column, row);
  if (!hit || hit.gate.subcircuit === undefined) return restricted(title, `There is no sub-circuit at column ${column + 1}, q${row}.`);
  const { gate, column: a } = hit;
  const name = `'${gate.subcircuit}'`;
  if (gate.expanded === expanded) return okPlan(circuit, `${name} is already ${expanded ? 'expanded' : 'collapsed'}.`, { column: a });
  const next = withExpanded(gate, expanded);
  const cols = replaceGateIn(circuit.columns, a, gate, next);
  const direct = tryColumns(circuit, cols);
  const done = `${expanded ? 'Expanded' : 'Collapsed'} ${name}.`;
  if (direct) return okPlan(direct, done, { column: a });
  const conflicts = conflictLines(cols, widthOf);
  const group = new Set([next]);
  if (expanded) {
    const shift = repaired(circuit, cols, shiftRepair, group);
    const remove = repaired(circuit, cols, removeBlockingRepair, group);
    return obstructed(title, `Expanded ${name} would not fit where it is.`, conflicts, [
      option('shift', 'Make room: later gates move right', shift && `${done.slice(0, -1)}; ${describeShift(shift.log)}.`, shift && shift.circuit, `${done.slice(0, -1)}, making room for it.`),
      option('remove', 'Remove the gates in the way', remove && `${done.slice(0, -1)} and remove ${removedText(remove.removed)}.`, remove && remove.circuit, remove && `${done.slice(0, -1)} and removed ${removedText(remove.removed)}.`),
    ]);
  }
  const isolated = isolateBox(cols, widthOf, a, next);
  const alone = tryColumns(circuit, isolated.columns);
  const remove = repaired(circuit, cols, removeBlockingRepair, group);
  return obstructed(title, `Collapsed ${name} runs ${widthOf(gate.subcircuit)} steps and needs a column of its own.`, conflicts, [
    option('isolate', 'Move it into a column of its own', `Collapse ${name} and move it alone into column ${isolated.column + 1}; the other gates keep their order.`, alone, `Collapsed ${name} into column ${isolated.column + 1}.`),
    option('remove', 'Remove the gates in the way', remove && `Collapse ${name} and remove ${removedText(remove.removed)}.`, remove && remove.circuit, remove && `Collapsed ${name} and removed ${removedText(remove.removed)}.`),
  ]);
}

function rootBoxes(circuit, keep) {
  const out = [];
  circuit.columns.forEach((col, c) => { for (const gate of col.gates) if (gate.subcircuit !== undefined && keep(gate)) out.push({ gate, column: c }); });
  return out;
}

function expandAll(circuit, widthOf) {
  const title = 'Expand all sub-circuits';
  const targets = rootBoxes(circuit, (g) => !g.expanded && widthOf(g.subcircuit) > 1);
  if (targets.length === 0) return okPlan(circuit, rootBoxes(circuit, () => true).length === 0 ? 'There are no sub-circuits.' : 'Every sub-circuit is already expanded.');
  const group = new Set();
  let cols = circuit.columns;
  for (const t of targets) {
    const gate = withExpanded(t.gate, true);
    group.add(gate);
    cols = replaceGateIn(cols, t.column, t.gate, gate);
  }
  const res = repaired(circuit, cols, shiftRepair, group);
  if (!res) return restricted(title, 'The sub-circuits cannot all be expanded.');
  const room = describeShift(res.log.filter((e) => !targets.some((t) => t.gate === e.gate)));
  const names = nameList(targets.map((t) => t.gate));
  return okPlan(res.circuit, `Expanded ${plural(targets.length, 'sub-circuit')} (${names})${room ? `; ${room}` : ''}.`);
}

// Collapse every box that can be collapsed alone, repeating until nothing more changes.
function collapsePartial(circuit, widthOf, targets) {
  let cols = circuit.columns;
  let pending = targets;
  for (let progress = true; progress && pending.length > 0;) {
    progress = false;
    for (const t of [...pending]) {
      const tryCols = replaceGateIn(cols, t.column, t.gate, withExpanded(t.gate, false));
      if (layoutConflicts(tryCols, widthOf).length > 0) continue;
      cols = tryCols;
      pending = pending.filter((p) => p !== t);
      progress = true;
    }
  }
  return pending.length === targets.length ? null : { circuit: tryColumns(circuit, cols), left: pending.map((p) => p.gate) };
}

// Collapse everything, then give every wide box that shares a column its own column.
function collapseIsolated(circuit, widthOf, cols, count) {
  let cur = cols;
  for (let step = 0; step < count * 4 + 4; step++) {
    const conflict = layoutConflicts(cur, widthOf)[0];
    if (!conflict) return tryColumns(circuit, cur);
    const shared = conflict.kind === 'shared';
    cur = isolateBox(cur, widthOf, shared ? conflict.ownerColumn : conflict.otherColumn, shared ? conflict.owner : conflict.other).columns;
  }
  return null;
}

function collapseAll(circuit, widthOf) {
  const title = 'Collapse all sub-circuits';
  const targets = rootBoxes(circuit, (g) => g.expanded);
  if (targets.length === 0) return okPlan(circuit, rootBoxes(circuit, () => true).length === 0 ? 'There are no sub-circuits.' : 'Every sub-circuit is already collapsed.');
  let cols = circuit.columns;
  const collapsed = targets.map((t) => {
    const gate = withExpanded(t.gate, false);
    cols = replaceGateIn(cols, t.column, t.gate, gate);
    return gate;
  });
  const done = `Collapsed ${plural(targets.length, 'sub-circuit')} (${nameList(targets.map((t) => t.gate))}).`;
  const direct = tryColumns(circuit, cols);
  if (direct) return okPlan(direct, done);
  const partial = collapsePartial(circuit, widthOf, targets);
  const isolated = collapseIsolated(circuit, widthOf, cols, collapsed.length);
  return obstructed(title, 'Some sub-circuits cannot be collapsed where they are: collapsed, they would need columns of their own.', conflictLines(cols, widthOf), [
    option('partial', 'Collapse only those that fit', partial && partial.circuit && `Collapse ${plural(targets.length - partial.left.length, 'sub-circuit')}; ${nameList(partial.left)} stays expanded.`, partial && partial.circuit, partial && `Collapsed ${plural(targets.length - partial.left.length, 'sub-circuit')}; ${nameList(partial.left)} stayed expanded.`),
    option('isolate', 'Collapse all, giving wide ones their own column', 'Every sub-circuit is collapsed; those that share a column with other gates move into a column of their own.', isolated, done),
  ]);
}

export function planSetAllExpanded(circuit, expanded) {
  const widthOf = widthTable(circuit.subcircuits);
  return expanded ? expandAll(circuit, widthOf) : collapseAll(circuit, widthOf);
}
