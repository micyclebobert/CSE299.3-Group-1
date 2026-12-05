// Mirrors src/circuit/_layoutRepair.js 1:1 (box layout repairs and raw documents).
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok, throws } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { layoutConflicts, widthTable, gridExtent } from '../../src/circuit/_boxLayout.js';
import {
  withExpanded, insertEmptyColumn, replaceGateIn, removeGates, shiftRepair, removeBlockingRepair,
  unequipRepair, rawDocument, boxNames, definitionOrder, usedClosure, buildCircuit, scopeColumns,
  withScopeColumns, scopeOrder, migrateLegacyLayout,
} from '../../src/circuit/_layoutRepair.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { mulberry32 } from '../helpers/mulberry32.js';
import { randomCircuit } from '../helpers/randomCircuit.js';
import '../../src/_main.js';

const col = (...gates) => new GateColumn({ gates });
const H = (t) => new Gate({ name: 'H', target: t });
const X = (t) => new Gate({ name: 'X', target: t });
const CNOT = (c, t) => new Gate({ name: 'CNOT', target: t, controls: [{ row: c, on: true }] });
const box = (name, target, rowSpan, expanded = false) => new Gate({ subcircuit: name, target, rowSpan, expanded });
const chain = (n) => new Circuit({ numQubits: 1, columns: Array.from({ length: n }, () => col(H(0))) });
const W3 = chain(3);
const W3table = { W3 };
const widthOf = widthTable(W3table);
const conflictCount = (cols) => layoutConflicts(cols, widthOf).length;
const build = (numQubits, columns) => new Circuit({ numQubits, columns, subcircuits: W3table });

const stateOf = (circuit) => {
  const sv = evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
  const out = [];
  for (let i = 0; i < 2 ** circuit.numQubits; i++) out.push(sv.getRe(i), sv.getIm(i));
  return out;
};
const maxDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
test('withExpanded toggles boxes, keeps geometry, and returns plain gates unchanged', () => {
  const b = box('W3', 2, 1);
  const e = withExpanded(b, true);
  strictEqual(e.expanded, true);
  strictEqual(e.subcircuit, 'W3');
  strictEqual(e.target, 2);
  strictEqual(e.rowSpan, 1);
  strictEqual(withExpanded(e, true), e);
  strictEqual(withExpanded(e, false).expanded, false);
  const h = H(0);
  strictEqual(withExpanded(h, true), h);
});

test('insertEmptyColumn inserts in range and pads past the end', () => {
  const cols = [col(H(0)), col(X(0))];
  const mid = insertEmptyColumn(cols, 1);
  strictEqual(mid.length, 3);
  strictEqual(mid[1].gates.length, 0);
  strictEqual(mid[2], cols[1]);
  const padded = insertEmptyColumn(cols, 5);
  strictEqual(padded.length, 6);
  ok(padded.slice(2).every((c) => c.gates.length === 0));
  strictEqual(cols.length, 2, 'input untouched');
  strictEqual(insertEmptyColumn([], 0).length, 1);
});

test('replaceGateIn and removeGates are immutable and targeted', () => {
  const a = H(0);
  const b = X(1);
  const cols = [col(a, b), col(a)];
  const swapped = replaceGateIn(cols, 0, a, H(2));
  strictEqual(swapped[0].gates[0].target, 2);
  strictEqual(swapped[1], cols[1], 'other columns reused');
  const gone = removeGates(cols, new Set([a]));
  deepStrictEqual(gone.map((c) => c.gates.length), [1, 0]);
  strictEqual(gone[0].gates[0], b);
  const untouched = [col(b)];
  strictEqual(removeGates(untouched, new Set([a]))[0], untouched[0], 'unaffected columns reused');
});

const shared = () => { const b = box('W3', 0, 1); return { b, o: H(1), cols: [col(b, H(1))] }; };
const spanCase = () => { const b = box('W3', 0, 1, true); return { b, o: X(0), cols: [col(b), col(X(0))] }; };
const inSpanCase = () => { const b = box('W3', 0, 1, true); const w = box('W3', 1, 1); return { b, w, cols: [col(b), col(w)] }; };

test('shiftRepair: shared conflict expands the owner', () => {
  const { b, cols } = shared();
  const { columns, log } = shiftRepair(cols, widthOf);
  strictEqual(conflictCount(columns), 0);
  strictEqual(log[0].gate, b);
  ok(log[0].action === 'expand' && columns[0].gates.some((g) => g.subcircuit && g.expanded));
});

test('shiftRepair: span conflict inserts an empty column before the blocker', () => {
  const { b, cols } = spanCase();
  const { columns, log } = shiftRepair(cols, widthOf);
  strictEqual(conflictCount(columns), 0);
  deepStrictEqual(log[0], { action: 'insert', column: 1, gate: b });
  ok(columns[0].gates[0] === b && gridExtent(columns, widthOf) >= 4, 'anchor untouched');
});

test('shiftRepair: inSpan conflict expands the collapsed box inside the span', () => {
  const { w, cols } = inSpanCase();
  const { columns, log } = shiftRepair(cols, widthOf);
  strictEqual(conflictCount(columns), 0);
  ok(log.some((l) => l.action === 'expand' && l.gate === w));
  build(2, columns);
});

test('shiftRepair on a valid layout does nothing', () => {
  const cols = [col(box('W3', 0, 1)), col(H(0))];
  const { columns, log } = shiftRepair(cols, widthOf);
  strictEqual(columns, cols);
  deepStrictEqual(log, []);
});

test('removeBlockingRepair removes the other party for each kind', () => {
  const s = shared();
  let r = removeBlockingRepair(s.cols, widthOf);
  strictEqual(conflictCount(r.columns), 0);
  deepStrictEqual(r.removed, [s.o]);
  const p = spanCase();
  r = removeBlockingRepair(p.cols, widthOf);
  deepStrictEqual(r.removed, [p.o]);
  strictEqual(conflictCount(r.columns), 0);
  const i = inSpanCase();
  r = removeBlockingRepair(i.cols, widthOf);
  deepStrictEqual(r.removed, [i.w]);
  strictEqual(conflictCount(r.columns), 0);
});

test('unequipRepair removes the box side for each kind', () => {
  const s = shared();
  let r = unequipRepair(s.cols, widthOf);
  deepStrictEqual(r.removed, [s.b]);
  strictEqual(conflictCount(r.columns), 0);
  const p = spanCase();
  r = unequipRepair(p.cols, widthOf);
  deepStrictEqual(r.removed, [p.b]);
  strictEqual(conflictCount(r.columns), 0);
  const i = inSpanCase();
  r = unequipRepair(i.cols, widthOf);
  strictEqual(conflictCount(r.columns), 0);
  strictEqual(r.removed.length, 1);
});

test('group restriction leaves conflicts the group is not part of', () => {
  const a = box('W3', 0, 1);
  const b = box('W3', 0, 1);
  const cols = [col(a, H(1)), col(), col(), col(), col(b, H(1))];
  strictEqual(conflictCount(cols), 2);
  const group = new Set([a]);
  const { columns } = shiftRepair(cols, widthOf, group);
  strictEqual(conflictCount(columns), 1, 'only the other box conflict remains');
  strictEqual(group.size, 2, 'replacement box joins the group');
  strictEqual(layoutConflicts(columns, widthOf)[0].owner, b);
  const kept = removeBlockingRepair(cols, widthOf, new Set([a]));
  strictEqual(conflictCount(kept.columns), 1);
  strictEqual(kept.removed.length, 1);
  const kept2 = unequipRepair(cols, widthOf, new Set([a]));
  ok(conflictCount(kept2.columns) === 1 && kept2.removed[0] === a);
  strictEqual(conflictCount(shiftRepair(cols, widthOf).columns), 0);
});

test('chained conflicts terminate with no conflicts', () => {
  const a = box('W3', 0, 1, true);
  const b = box('W3', 0, 1, true);
  const c = box('W3', 1, 1);
  const cols = [col(a), col(b, c), col(X(0), X(1)), col(box('W3', 0, 1), H(1))];
  ok(conflictCount(cols) > 3);
  const { columns } = shiftRepair(cols, widthOf);
  strictEqual(conflictCount(columns), 0);
  build(2, columns);
});

test('rawDocument and buildCircuit round-trip, dropping unused definitions', () => {
  const Z = chain(1);
  const A = new Circuit({ numQubits: 1, columns: [col(box('Z', 0, 1)), col(H(0))], subcircuits: { Z } });
  const unused = chain(2);
  const c = new Circuit({ numQubits: 2, columns: [col(box('A', 1, 1)), col(H(0))], subcircuits: { A, Z, Unused: unused } });
  const raw = rawDocument(c);
  deepStrictEqual(Object.keys(raw.defs).sort(), ['A', 'Unused', 'Z']);
  strictEqual(raw.columns, c.columns);
  const rebuilt = buildCircuit(raw);
  deepStrictEqual(Object.keys(rebuilt.subcircuits).sort(), ['A', 'Z']);
  ok(rebuilt.isEqualTo(new Circuit({ numQubits: 2, columns: c.columns, subcircuits: { A, Z } })));
  const order = definitionOrder(raw.defs);
  strictEqual(order.length, 3);
  ok(order.indexOf('Z') < order.indexOf('A'));
  deepStrictEqual([...usedClosure(raw.columns, raw.defs)].sort(), ['A', 'Z']);
  deepStrictEqual([...boxNames(raw.columns)], ['A']);
});

test('definitionOrder puts dependencies first even against alphabetical order', () => {
  const defs = {
    A: { numQubits: 1, columns: [col(box('Z', 0, 1))] },
    Z: { numQubits: 1, columns: [col(H(0))] },
    M: { numQubits: 1, columns: [col(box('A', 0, 1))] },
  };
  const order = definitionOrder(defs);
  ok(order.indexOf('Z') < order.indexOf('A') && order.indexOf('A') < order.indexOf('M'));
});

test('buildCircuit validates layouts', () => {
  const raw = { numQubits: 2, columns: [col(box('W3', 0, 1), H(1))], defs: { W3: { numQubits: 1, columns: W3.columns } } };
  throws(() => buildCircuit(raw), /layout conflict/);
});

test('scopeColumns, withScopeColumns and scopeOrder', () => {
  const inner = chain(2);
  const mid = new Circuit({ numQubits: 1, columns: [col(box('In', 0, 1))], subcircuits: { In: inner } });
  const c = new Circuit({ numQubits: 1, columns: [col(box('Mid', 0, 1))], subcircuits: { Mid: mid, In: inner } });
  const raw = rawDocument(c);
  strictEqual(scopeColumns(raw, null), raw.columns);
  strictEqual(scopeColumns(raw, 'In'), inner.columns);
  const root2 = withScopeColumns(raw, null, []);
  strictEqual(root2.columns.length, 0);
  strictEqual(root2.defs, raw.defs);
  const def2 = withScopeColumns(raw, 'In', []);
  strictEqual(def2.defs.In.columns.length, 0);
  strictEqual(def2.defs.Mid, raw.defs.Mid);
  strictEqual(raw.defs.In.columns.length, 2, 'immutable');
  deepStrictEqual(scopeOrder(raw), ['In', 'Mid', null]);
});

test('migrateLegacyLayout: no-op when any expanded box exists, expands otherwise', () => {
  const conflicting = [col(box('W3', 0, 1, true)), col(X(0))];
  strictEqual(migrateLegacyLayout(conflicting, W3table), conflicting);
  const legacy = [col(box('W3', 0, 1), H(1)), col(X(1))];
  const out = migrateLegacyLayout(legacy, W3table);
  ok(out[0].gates.find((g) => g.subcircuit).expanded);
  strictEqual(layoutConflicts(out, widthOf).length, 0);
  const clean = [col(box('W3', 0, 1)), col(H(0))];
  const same = migrateLegacyLayout(clean, W3table);
  ok(same.length === 2 && same[0].gates[0].expanded === false, 'lone wide box stays collapsed');
  const spaced = migrateLegacyLayout([col(box('W3', 0, 1), H(1)), col(CNOT(0, 1))], W3table);
  ok(spaced.length >= 4, 'spacer columns inserted before the dependent gate');
  strictEqual(spaced[1].gates.length, 0);
});

// ---------------------------------------------------------------------------
// Property tests
// ---------------------------------------------------------------------------

test('property: inserting an empty column anywhere keeps validity and the final state', () => {
  let withExpandedBoxes = 0;
  for (let seed = 1; seed <= 160; seed++) {
    const rng = mulberry32(seed);
    const c = randomCircuit(rng, { subcircuits: true, maxPerColumn: 4 });
    if (c.columns.some((cl) => cl.gates.some((g) => g.expanded))) withExpandedBoxes++;
    const before = stateOf(c);
    const w = widthTable(c.subcircuits);
    for (let at = 0; at <= gridExtent(c.columns, w); at++) {
      const next = new Circuit({ numQubits: c.numQubits, columns: insertEmptyColumn(c.columns, at), subcircuits: c.subcircuits });
      ok(maxDiff(before, stateOf(next)) < 1e-12, `seed ${seed} at ${at}`);
    }
  }
  ok(withExpandedBoxes > 0, 'the generator exercised expanded boxes');
});

// ---- legacy reference ------------------------------------------------------

const KINDS = ['H', 'X', 'Rx', 'CNOT', 'SWAP', 'box', 'box'];
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function legacyColumns(rng, numQubits, count, boxes) {
  const columns = [];
  for (let c = 0; c < count; c++) {
    const free = Array.from({ length: numQubits }, (_, r) => r);
    const gates = [];
    for (let k = 1 + Math.floor(rng() * 3); k > 0; k--) {
      const kind = pick(rng, boxes.length > 0 ? KINDS : KINDS.filter((x) => x !== 'box'));
      const take = () => free.splice(Math.floor(rng() * free.length), 1)[0];
      if (kind === 'box') {
        const [name, rows] = pick(rng, boxes);
        const starts = free.filter((r) => Array.from({ length: rows }, (_, i) => free.includes(r + i)).every(Boolean));
        if (starts.length === 0) continue;
        const start = pick(rng, starts);
        for (let i = 0; i < rows; i++) free.splice(free.indexOf(start + i), 1);
        gates.push(new Gate({ subcircuit: name, target: start, rowSpan: rows, expanded: false }));
      } else if (kind === 'CNOT' || kind === 'SWAP') {
        if (free.length < 2) continue;
        const t = take();
        const o = take();
        gates.push(kind === 'CNOT' ? CNOT(o, t) : new Gate({ name: 'SWAP', target: t, target2: o }));
      } else if (free.length > 0) {
        const t = take();
        gates.push(kind === 'Rx' ? new Gate({ name: 'Rx', target: t, thetaRad: (rng() * 2 - 1) * 6 }) : new Gate({ name: kind, target: t }));
      }
    }
    columns.push(new GateColumn({ gates }));
  }
  return columns;
}

// Old flatten rule: each non-empty column takes max(1, inner widths) steps; plain gates run in its first step.
function legacyReference(columns, rawDefs) {
  const memo = new Map();
  const width = (name) => {
    if (!memo.has(name)) memo.set(name, scopeWidth(rawDefs[name].columns));
    return memo.get(name);
  };
  const colWidth = (column) => (column.gates.length === 0 ? 0
    : Math.max(1, ...column.gates.filter((g) => g.subcircuit !== undefined).map((g) => width(g.subcircuit))));
  const scopeWidth = (cols) => cols.reduce((s, c) => s + colWidth(c), 0);
  const out = [];
  const emit = (cols, shift, start) => {
    let vc = start;
    for (const column of cols) {
      for (const g of column.gates) {
        if (g.subcircuit !== undefined) { emit(rawDefs[g.subcircuit].columns, shift + g.target, vc); continue; }
        out.push({
          gateId: g.name, target: g.target + shift, target2: g.target2 === undefined ? undefined : g.target2 + shift,
          thetaRad: g.thetaRad, controls: g.controls.map((k) => ({ row: k.row + shift, on: k.on })), virtualColumn: vc,
        });
      }
      vc += colWidth(column);
    }
  };
  emit(columns, 0, 0);
  return out;
}

const keyOf = (i) => JSON.stringify([i.gateId, i.target, i.controls, i.target2 === undefined ? null : i.target2, i.thetaRad === undefined ? null : i.thetaRad]);
const multisets = (instrs) => {
  const m = new Map();
  for (const i of instrs) m.set(i.virtualColumn, [...(m.get(i.virtualColumn) ?? []), keyOf(i)].sort());
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
};
const asSchedule = (instrs) => scheduleColumns(instrs.map((i) => ({ ...i, column: 0, subcircuit: undefined })));

// Random raw document: definitions are legacy layouts too (migrated in dependency order).
function legacyDocument(rng) {
  const numQubits = 2 + Math.floor(rng() * 3);
  const rawDefs = {
    L1: { numQubits: 1, columns: legacyColumns(rng, 1, 1 + Math.floor(rng() * 2), []) },
    L2: { numQubits: 2, columns: legacyColumns(rng, 2, 1 + Math.floor(rng() * 3), []) },
  };
  rawDefs.Nest = { numQubits: 2, columns: legacyColumns(rng, 2, 1 + Math.floor(rng() * 3), [['L1', 1], ['L2', 2]]) };
  const columns = legacyColumns(rng, numQubits, 2 + Math.floor(rng() * 5), [['L1', 1], ['L2', 2], ['Nest', 2]]);
  return { numQubits, columns, rawDefs };
}

function migratedCircuit(doc) {
  const defs = {};
  for (const name of ['L1', 'L2', 'Nest']) {
    defs[name] = { numQubits: doc.rawDefs[name].numQubits, columns: migrateLegacyLayout(doc.rawDefs[name].columns, defs) };
  }
  const columns = migrateLegacyLayout(doc.columns, defs);
  return buildCircuit({ numQubits: doc.numQubits, columns, defs });
}

test('property: migrateLegacyLayout reproduces the legacy schedule and final state', () => {
  let touched = 0;
  for (let seed = 1; seed <= 160; seed++) {
    const doc = legacyDocument(mulberry32(seed));
    const circuit = migratedCircuit(doc);
    const w = widthTable(circuit.subcircuits);
    strictEqual(layoutConflicts(circuit.columns, w).length, 0);
    if (circuit.columns.some((cl) => cl.gates.some((g) => g.expanded))) touched++;
    const reference = legacyReference(doc.columns, doc.rawDefs);
    const actual = flattenCircuit(circuit);
    deepStrictEqual(multisets(actual), multisets(reference), `seed ${seed}: per-virtualColumn gates`);
    const n = circuit.numQubits;
    const a = evaluate(scheduleColumns(actual), n);
    const b = evaluate(asSchedule(reference), n);
    for (let i = 0; i < 2 ** n; i++) {
      ok(Math.abs(a.getRe(i) - b.getRe(i)) < 1e-12 && Math.abs(a.getIm(i) - b.getIm(i)) < 1e-12, `seed ${seed} amp ${i}`);
    }
  }
  ok(touched > 0, 'some seeds needed migration');
});

test('property: removeBlockingRepair and unequipRepair only remove gates and end conflict free', () => {
  for (let seed = 1; seed <= 160; seed++) {
    const rng = mulberry32(seed + 1000);
    const doc = legacyDocument(rng);
    const defs = {};
    for (const name of ['L1', 'L2', 'Nest']) defs[name] = { numQubits: doc.rawDefs[name].numQubits, columns: migrateLegacyLayout(doc.rawDefs[name].columns, defs) };
    const w = widthTable(defs);
    const original = new Set(doc.columns.flatMap((c) => c.gates));
    const all = [...original];
    const group = rng() < 0.5 ? null : new Set(all.filter(() => rng() < 0.5));
    for (const repair of [removeBlockingRepair, unequipRepair]) {
      const { columns, removed } = repair(doc.columns, w, group === null ? null : new Set(group));
      const survivors = columns.flatMap((c) => c.gates);
      ok(survivors.length <= original.size);
      ok(survivors.every((g) => original.has(g)), 'survivors are the original objects');
      strictEqual(survivors.length + removed.length, original.size);
      if (group === null) strictEqual(layoutConflicts(columns, w).length, 0, `seed ${seed}`);
      else {
        const left = layoutConflicts(columns, w).filter((c) => group.has(c.owner) || group.has(c.other));
        strictEqual(left.length, 0, `seed ${seed} group`);
      }
    }
  }
});

test('legacy migration keeps a later free-row gate after the wide box (W3 repro)', () => {
  const out = migrateLegacyLayout([col(box('W3', 0, 1), H(1)), col(X(1))], W3table);
  const vcs = flattenCircuit(build(2, out)).map((i) => [i.gateId, i.virtualColumn]);
  deepStrictEqual(vcs.filter((v) => v[0] === 'X'), [['X', 3]]);
  strictEqual(vcs.filter((v) => v[0] === 'H' && v[1] === 0).length, 2, 'H(1) runs beside the first box step');
});
