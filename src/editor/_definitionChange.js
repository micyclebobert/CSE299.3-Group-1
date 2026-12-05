// =============================================================================
// src/editor/_definitionChange.js
// -----------------------------------------------------------------------------
// What happens to every circuit that uses a subcircuit when that subcircuit is
// edited. A wider definition can overlap gates or boxes elsewhere (an expanded
// instance now covers more columns, a collapsed one now runs several steps), and
// the growth cascades through definitions that contain it. This module finds
// each conflict, asks (through an injected `choose`) how to resolve it per
// instance, applies the repair, and loops because a repair can grow a
// definition further. Pure and DOM-free; nothing is written until every
// document resolved (a cancel anywhere changes nothing).
//
// choose(request) -> { [instanceId]: 'shift' | 'remove-blocking' | 'remove-instance' } | null
//   request = { document, scope (null = the circuit itself, else definition name),
//               instances: [{ id, name, column (0-based), rows, expanded, conflicts: [text] }] }
// =============================================================================

import { GateColumn } from '../circuit/GateColumn.js';
import { fromJson, toJson } from '../circuit/Serializer.js';
import { layoutConflicts, widthTable, describeConflict } from '../circuit/_boxLayout.js';
import {
  rawDocument, buildCircuit, scopeOrder, scopeColumns, withScopeColumns,
  shiftRepair, removeBlockingRepair, unequipRepair,
} from '../circuit/_layoutRepair.js';

const MAX_ROUNDS = 20;
export const STRATEGIES = Object.freeze(['shift', 'remove-blocking', 'remove-instance']);

function stripColumns(columns, name) {
  return columns.map((col) => (col.gates.some((g) => g.subcircuit === name)
    ? new GateColumn({ gates: col.gates.filter((g) => g.subcircuit !== name) }) : col));
}

// Raw document with the replacement circuits applied. -> { raw, stripped: [names] }
export function applyDefinitions(raw, replacements) {
  let next = raw;
  const stripped = [];
  for (const name of Object.keys(replacements)) {
    if (!next.defs[name]) continue;
    const fresh = replacements[name];
    if (fresh.numQubits !== next.defs[name].numQubits) {
      const defs = {};
      for (const [key, def] of Object.entries(next.defs)) {
        if (key !== name) defs[key] = { ...def, columns: stripColumns(def.columns, name) };
      }
      next = { ...next, columns: stripColumns(next.columns, name), defs };
      stripped.push(name);
    } else {
      next = { ...next, defs: { ...next.defs, [name]: { numQubits: fresh.numQubits, columns: fresh.columns } } };
    }
  }
  const defs = { ...next.defs };
  for (const name of Object.keys(replacements)) {
    if (stripped.includes(name) || !next.defs[name]) continue;
    for (const [dep, def] of Object.entries(replacements[name].subcircuits)) {
      if (!defs[dep] && !stripped.includes(dep)) defs[dep] = { numQubits: def.numQubits, columns: def.columns };
    }
  }
  return { raw: { ...next, defs }, stripped };
}

const isBox = (g) => g !== undefined && g.subcircuit !== undefined;

// Instances to ask about for one scope: group conflicts by their subject box.
function instancesOf(conflicts, columns, widthOf, changed) {
  const byGate = new Map();
  for (const conflict of conflicts) {
    const owner = isBox(conflict.owner) && changed.has(conflict.owner.subcircuit);
    const other = isBox(conflict.other) && changed.has(conflict.other.subcircuit);
    const subject = owner || !other ? conflict.owner : conflict.other;
    const column = subject === conflict.owner ? conflict.ownerColumn : conflict.otherColumn;
    if (!byGate.has(subject)) byGate.set(subject, { gate: subject, column, conflicts: [] });
    byGate.get(subject).conflicts.push(describeConflict(conflict, widthOf));
  }
  return [...byGate.values()].map((entry, i) => ({ ...entry, id: `i${i}` }));
}

function columnOf(columns, gate) {
  return columns.findIndex((col) => col.gates.includes(gate));
}

const gateName = (g) => g.subcircuit ?? g.name;

function repairGroup(raw, scope, picks, instances, strategy, report) {
  const group = new Set(instances.filter((i) => picks[i.id] === strategy).map((i) => i.gate));
  if (group.size === 0) return raw;
  const before = scopeColumns(raw, scope);
  const widthOf = widthTable(raw.defs);
  let columns;
  if (strategy === 'shift') {
    const out = shiftRepair(before, widthOf, group);
    columns = out.columns;
    for (const l of out.log) report.push({ scope, action: 'shift', detail: l.action, name: gateName(l.gate), column: l.column });
  } else {
    const out = strategy === 'remove-instance' ? unequipRepair(before, widthOf, group) : removeBlockingRepair(before, widthOf, group);
    columns = out.columns;
    for (const g of out.removed) report.push({ scope, action: strategy, name: gateName(g), column: columnOf(before, g) });
  }
  return withScopeColumns(raw, scope, columns);
}

// Resolution as a generator: yields requests, receives answers, returns the result or null (cancelled).
function* resolveSteps(circuit, replacements, label) {
  const base = rawDocument(circuit);
  const oldWidth = widthTable(base.defs);
  const applied = applyDefinitions(base, replacements);
  let raw = applied.raw;
  const report = applied.stripped.map((name) => ({ scope: null, action: 'strip', name, column: -1 }));
  for (const scope of scopeOrder(raw)) {
    for (let round = 0; ; round++) {
      if (round > MAX_ROUNDS) throw new Error('Conflict resolution did not converge');
      const widthOf = widthTable(raw.defs);
      const columns = scopeColumns(raw, scope);
      const conflicts = layoutConflicts(columns, widthOf);
      if (conflicts.length === 0) break;
      const changed = new Set(Object.keys(raw.defs).filter((n) => oldWidth(n) !== widthOf(n)));
      const instances = instancesOf(conflicts, columns, widthOf, changed);
      const picks = yield {
        document: label,
        scope,
        instances: instances.map((i) => ({ id: i.id, name: i.gate.subcircuit, column: i.column, rows: [...i.gate.rows], expanded: i.gate.expanded === true, conflicts: i.conflicts })),
      };
      if (picks === null || picks === undefined) return null;
      const chosen = {};
      for (const i of instances) chosen[i.id] = STRATEGIES.includes(picks[i.id]) ? picks[i.id] : 'shift';
      for (const strategy of ['remove-instance', 'remove-blocking', 'shift']) {
        raw = repairGroup(raw, scope, chosen, instances, strategy, report);
      }
    }
  }
  const out = report.map((r) => ({ ...r, document: label }));
  return { circuit: buildCircuit(raw), report: out, stripped: applied.stripped };
}

function drive(gen, answer) {
  let step = gen.next();
  while (!step.done) step = gen.next(answer(step.value));
  return step.value;
}

async function driveAsync(gen, answer) {
  let step = gen.next();
  while (!step.done) step = gen.next(await answer(step.value));
  return step.value;
}

// Apply replacement definitions to a circuit, asking `choose` about conflicts. -> result | null
export function resolveDocument(circuit, replacements, choose, label = 'the circuit') {
  return driveAsync(resolveSteps(circuit, replacements, label), choose);
}

// Same without questions: every conflict is resolved by making room. Never cancels.
export function resolveDocumentSync(circuit, replacements, label = 'the circuit') {
  const all = (req) => Object.fromEntries(req.instances.map((i) => [i.id, 'shift']));
  return drive(resolveSteps(circuit, replacements, label), all);
}

function parseOrNull(json) {
  try { return fromJson(json); } catch { return null; }
}

const parentLabel = (p) => `the circuit "${p.label ?? p.name ?? 'Untitled'}"`;

// Items (other than `name`) that use `name` at any depth, or use an item that does; dependencies first.
function affectedItems(items, name) {
  const parsed = items.filter((it) => it.name !== name).map((it) => ({ item: it, circuit: parseOrNull(it.circuit) })).filter((e) => e.circuit);
  const affected = new Set([name]);
  const picked = [];
  for (let grew = true; grew;) {
    grew = false;
    for (const e of parsed) {
      if (affected.has(e.item.name) || !Object.keys(e.circuit.subcircuits).some((n) => affected.has(n))) continue;
      affected.add(e.item.name);
      picked.push(e);
      grew = true;
    }
  }
  const size = (e) => Object.keys(e.circuit.subcircuits).length;
  return picked.sort((a, b) => size(a) - size(b) || a.item.name.localeCompare(b.item.name));
}

/**
 * Definition `name` becomes `circuit`. Resolves every library item and parent document that uses it.
 * -> { items, parents: [{ index, json }], report } or null when cancelled (nothing is changed either way).
 */
export async function resolveDefinitionChange({ items, parents = [], name, circuit, choose }) {
  const replacements = { [name]: circuit };
  const report = [];
  const updated = new Map();
  const remember = (result) => {
    for (const [dep, def] of Object.entries(result.circuit.subcircuits)) if (!replacements[dep]) replacements[dep] = def;
    report.push(...result.report);
  };
  for (const { item, circuit: before } of affectedItems(items, name)) {
    const result = await resolveDocument(before, replacements, choose, `subcircuit "${item.name}"`);
    if (result === null) return null;
    replacements[item.name] = result.circuit;
    remember(result);
    if (!result.circuit.isEqualTo(before)) updated.set(item.name, toJson(result.circuit));
  }
  const changedParents = [];
  for (let index = 0; index < parents.length; index++) {
    const before = parseOrNull(parents[index].json);
    if (!before) continue;
    const result = await resolveDocument(before, replacements, choose, parentLabel(parents[index]));
    if (result === null) return null;
    remember(result);
    if (!result.circuit.isEqualTo(before)) changedParents.push({ index, json: toJson(result.circuit) });
  }
  const next = items.map((it) => (updated.has(it.name) ? { name: it.name, circuit: updated.get(it.name) } : it));
  return { items: next, parents: changedParents, report };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One short sentence about what a resolution changed ('' when nothing). */
export function summarize(report) {
  const parts = [];
  const docs = (list) => [...new Set(list.map((r) => r.document).filter(Boolean))].join(', ');
  const by = (action) => report.filter((r) => r.action === action);
  const shifts = by('shift');
  if (shifts.length > 0) parts.push(`made room (${plural(shifts.length, 'move')}) in ${docs(shifts)}`);
  const blocking = by('remove-blocking');
  if (blocking.length > 0) parts.push(`removed ${plural(blocking.length, 'blocking gate')} in ${docs(blocking)}`);
  const gone = by('remove-instance');
  if (gone.length > 0) parts.push(`removed ${plural(gone.length, 'instance')} (${[...new Set(gone.map((r) => r.name))].join(', ')}) in ${docs(gone)}`);
  const strip = by('strip');
  if (strip.length > 0) parts.push(`removed boxes whose row count changed (${[...new Set(strip.map((r) => r.name))].join(', ')})`);
  return parts.length === 0 ? '' : `Adjusted layout: ${parts.join('; ')}.`;
}

const rowText = (rows) => (rows.length === 0 ? '' : rows.length === 1 ? `row q${rows[0]}` : `rows q${Math.min(...rows)}–q${Math.max(...rows)}`);

/** Items-mode request for the ConflictDialog. */
export function dialogRequest(request) {
  const where = request.scope === null
    ? `In ${request.document}`
    : `In subcircuit "${request.scope}" (inside ${request.document})`;
  const choices = [
    { id: 'shift', label: 'Make room (move later gates right)' },
    { id: 'remove-blocking', label: 'Remove the gates in the way' },
    { id: 'remove-instance', label: 'Remove this instance' },
  ];
  return {
    title: 'Subcircuit change causes conflicts',
    message: `${where}, the changed subcircuit no longer fits. Choose how to resolve each instance, then apply. Cancel keeps everything as it was.`,
    conflicts: [],
    items: request.instances.map((i) => ({
      id: i.id,
      text: `"${i.name}" at column ${i.column + 1}, ${rowText(i.rows)}, ${i.expanded ? 'expanded' : 'collapsed'}`,
      conflicts: i.conflicts,
      choices,
      value: 'shift',
    })),
    applyLabel: 'Apply',
  };
}

/** choose function backed by a dialog whose ask(request) resolves { option, picks } or null. */
export function chooserFromDialog(dialog) {
  return (request) => dialog.ask(dialogRequest(request)).then((r) => (r ? r.picks : null));
}
