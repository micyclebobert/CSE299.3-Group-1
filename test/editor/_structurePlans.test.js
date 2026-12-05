import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { planInsertColumn, planDeleteColumns, planInsertRow, planDeleteRows } from '../../src/editor/_structurePlans.js';
import { blockedRows, widthTable } from '../../src/circuit/_boxLayout.js';
import { make, col, H, X, Z, CNOT, box, sameState, assertValidPlan, boxes, byId } from '../helpers/planFixtures.js';

const ids = (plan) => plan.options.map((o) => o.id);
const layoutOf = (circuit) => circuit.columns.map((c) => c.gates.map((g) => g.subcircuit ?? g.name).join('+'));

// ---------------------------------------------------------------------------- insert column

// A expanded on q0 covers columns 0-2; Z follows it at column 3.
const spanned = () => make(2, [col(box('A', 0, 1, true), H(1)), col(), col(), col(Z(0))]);

test('insert column: outside every span it is direct, including at the anchor and just past the span', () => {
  const c = spanned();
  for (const at of [0, 3, 4, 9]) {
    const plan = planInsertColumn(c, at);
    strictEqual(plan.ok, true, `at ${at}`);
    assertValidPlan(plan);
    sameState(c, plan.circuit);
    strictEqual(plan.circuit.columns[at].gates.length, 0);
    strictEqual(plan.circuit.columns.length, Math.max(at, c.columns.length) + 1);
  }
});

test('insert column: strictly inside a span offers here / after / before, all state preserving', () => {
  const c = spanned();
  for (const at of [1, 2]) {
    const plan = planInsertColumn(c, at);
    strictEqual(plan.ok, false);
    assertValidPlan(plan);
    deepStrictEqual(ids(plan), ['here', 'after', 'before']);
    deepStrictEqual(plan.options.map((o) => o.at), [at, 3, 0]);
    ok(plan.options[0].detail.includes('q0'));
    ok(plan.conflicts[0].includes("'A'"));
    for (const o of plan.options) sameState(c, o.circuit);
    const here = byId(plan, 'here').circuit;
    ok(blockedRows(here.columns, widthTable(here.subcircuits), at, 2).has(0), 'the new column stays blocked on the box rows');
  }
});

test('insert column: pushing the point out of one span can land inside another', () => {
  // A on q0 covers 0-2, B (2 steps) on q1 covers 2-3.
  const after = make(2, [col(box('A', 0, 1, true)), col(), col(box('B', 1, 1, true)), col()]);
  const planAfter = planInsertColumn(after, 2);
  assertValidPlan(planAfter);
  deepStrictEqual(planAfter.options.map((o) => o.at), [2, 4, 0]);
  // B on q1 covers 0-1, A on q0 covers 1-3: going left from 2 passes both anchors.
  const before = make(2, [col(box('B', 1, 1, true)), col(box('A', 0, 1, true)), col(), col()]);
  const planBefore = planInsertColumn(before, 2);
  assertValidPlan(planBefore);
  deepStrictEqual(planBefore.options.map((o) => o.at), [2, 4, 0]);
  for (const o of [...planAfter.options, ...planBefore.options]) ok(o.circuit.columns.length >= 4);
});

test('insert column: spans of different lengths and several instances of one definition in the same region', () => {
  const c = make(2, [col(box('A', 0, 1, true)), col(box('A', 1, 1, true)), col(), col(), col()]);
  const plan = planInsertColumn(c, 2);
  assertValidPlan(plan);
  deepStrictEqual(plan.options.map((o) => o.at), [2, 4, 0]);
  ok(plan.conflicts.length === 2);
  const mixed = make(2, [col(box('A', 0, 1, true)), col(box('B', 1, 1, true)), col(), col()]);
  const m = planInsertColumn(mixed, 2);
  assertValidPlan(m);
  deepStrictEqual(m.options.map((o) => o.at), [2, 3, 0]);
  for (const o of m.options) sameState(mixed, o.circuit);
});

test('insert column: nested definitions use the root width of the box', () => {
  const expanded = make(2, [col(box('N', 0, 2, true)), col(), col(), col(H(0))]);
  const plan = planInsertColumn(expanded, 1);
  assertValidPlan(plan);
  deepStrictEqual(plan.options.map((o) => o.at), [1, 3, 0]);
  for (const o of plan.options) sameState(expanded, o.circuit);
  const collapsed = make(2, [col(box('N', 0, 2, false)), col(H(0))]);
  strictEqual(planInsertColumn(collapsed, 1).ok, true);
  strictEqual(planInsertColumn(collapsed, -1).ok, false);
  strictEqual(planInsertColumn(collapsed, 1.5).options.length, 0);
});

// ---------------------------------------------------------------------------- delete columns

test('delete columns: plain columns delete directly; the count and range are clamped to the grid', () => {
  const c = make(2, [col(H(0)), col(X(1)), col(Z(0))]);
  const plan = planDeleteColumns(c, 1, 5);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  strictEqual(plan.circuit.columns.length, 1);
  strictEqual(planDeleteColumns(c, 3, 3).ok, false);
  strictEqual(planDeleteColumns(c, 2, 1).options.length, 0);
  strictEqual(planDeleteColumns(make(2, []), 0, 0).ok, false);
});

test('delete columns: a box anchored in the range is deleted only through an explicit option', () => {
  const c = make(2, [col(H(1)), col(box('B', 0, 1, true)), col(), col(Z(1))]);
  for (const [a, b] of [[1, 1], [0, 2]]) {
    const plan = planDeleteColumns(c, a, b);
    strictEqual(plan.ok, false);
    assertValidPlan(plan);
    deepStrictEqual(ids(plan), ['delete']);
    ok(plan.options[0].label.includes("'B'"));
    ok(plan.conflicts[0].includes("'B'"));
    strictEqual(boxes(plan.options[0].circuit).length, 0);
  }
  // a collapsed one-step box counts too
  const small = make(1, [col(box('One', 0, 1))]);
  deepStrictEqual(ids(planDeleteColumns(small, 0, 0)), ['delete']);
});

test('delete columns: deleting the anchor column of a span, and the last covered column', () => {
  // A covers 0-2 and Z sits right after at column 3: any deleted column inside the span pulls Z into it.
  const c = make(2, [col(box('A', 0, 1, true), H(1)), col(), col(), col(Z(0))]);
  const plan = planDeleteColumns(c, 2, 2);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['keep', 'remove']);
  const keep = byId(plan, 'keep').circuit;
  deepStrictEqual(boxes(keep).map((b) => [b.gate.subcircuit, b.gate.expanded]), [['A', true]]);
  sameState(c, keep);
  const remove = byId(plan, 'remove').circuit;
  strictEqual(boxes(remove).length, 0);
  ok(remove.columns.some((cl) => cl.gates.some((g) => g.name === 'Z')), 'only the box goes, not the gate that squeezed it');
  const first = planDeleteColumns(c, 0, 0);
  deepStrictEqual(ids(first), ['delete']);
  ok(planDeleteColumns(c, 1, 1).options.length === 2);
});

test('delete columns: still valid after losing span columns means no option is needed', () => {
  const c = make(2, [col(box('A', 0, 1, true)), col(), col(), col(Z(1))]);
  const plan = planDeleteColumns(c, 1, 1);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  deepStrictEqual(boxes(plan.circuit).map((b) => b.gate.expanded), [true]);
});

test('delete columns: columns that only exist as the tail of a span cannot be deleted', () => {
  const c = make(1, [col(box('A', 0, 1, true))]);
  const plan = planDeleteColumns(c, 1, 2);
  strictEqual(plan.ok, false);
  deepStrictEqual(plan.options, []);
  ok(plan.reason.includes("'A'"));
  const part = make(2, [col(box('A', 0, 1, true)), col(H(1))]);
  const tail = planDeleteColumns(part, 1, 2);
  strictEqual(tail.ok, true);
  assertValidPlan(tail);
  strictEqual(tail.circuit.columns.length, 1);
});

test('delete columns: several boxes, and anchored plus reaching boxes are combined in each option', () => {
  const c = make(3, [col(box('A', 0, 1, true), box('A', 1, 1, true)), col(box('B', 2, 1, true)), col(), col(Z(0), Z(1))]);
  const plan = planDeleteColumns(c, 1, 1);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['keep', 'remove']);
  const keep = byId(plan, 'keep');
  ok(keep.detail.includes("'B'") && keep.detail.includes("'A'"));
  strictEqual(boxes(keep.circuit).filter((b) => b.gate.subcircuit === 'A').length, 2);
  strictEqual(boxes(keep.circuit).filter((b) => b.gate.subcircuit === 'B').length, 0);
  const remove = byId(plan, 'remove');
  strictEqual(boxes(remove.circuit).length, 0);
  ok(remove.detail.includes("'B'"));
});

test('delete columns: nested boxes keep their root width', () => {
  const c = make(2, [col(box('N', 0, 2, true)), col(), col(), col(Z(0))]);
  const plan = planDeleteColumns(c, 1, 2);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['keep', 'remove']);
  deepStrictEqual(boxes(byId(plan, 'keep').circuit).map((b) => b.gate.expanded), [true]);
});

// ---------------------------------------------------------------------------- insert row

test('insert row: free rows renumber gates, controls and boxes and keep expanded', () => {
  const c = make(4, [col(CNOT(0, 3), box('Bell', 1, 2, true))]);
  const plan = planInsertRow(c, 1);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  strictEqual(plan.circuit.numQubits, 5);
  const gates = plan.circuit.columns[0].gates;
  deepStrictEqual([gates[0].target, gates[0].controls[0].row, gates[1].target, gates[1].expanded], [4, 0, 2, true]);
});

test('insert row: exact box boundaries are not inside the box', () => {
  const c = make(3, [col(box('Bell', 1, 2))]);
  for (const at of [0, 1, 3]) strictEqual(planInsertRow(c, at).ok, true, `at ${at}`);
  strictEqual(planInsertRow(c, 4).ok, false);
  strictEqual(planInsertRow(c, -1).options.length, 0);
});

test('insert row: inside a box (collapsed or expanded, any column) offers above and below', () => {
  const c = make(5, [col(H(0)), col(box('Bell', 1, 2, false)), col(box('Bell', 2, 2, true)), col()]);
  const plan = planInsertRow(c, 2);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['above', 'below']);
  deepStrictEqual(plan.options.map((o) => o.at), [1, 4]);
  strictEqual(plan.options[0].circuit.numQubits, 6);
  strictEqual(plan.conflicts.length, 1, 'only the box that strictly contains the point blocks it');
  const hit = planInsertRow(c, 3);
  deepStrictEqual(hit.options.map((o) => o.at), [1, 4]);
});

test('insert row: moving past one box can land inside another', () => {
  const c = make(5, [col(box('Bell', 0, 2)), col(box('Bell', 1, 2)), col(box('Bell', 2, 2))]);
  const plan = planInsertRow(c, 1);
  deepStrictEqual(plan.options.map((o) => o.at), [0, 4]);
  assertValidPlan(plan);
  const inner = planInsertRow(c, 2);
  deepStrictEqual(inner.options.map((o) => o.at), [0, 4]);
  strictEqual(plan.options[1].circuit.columns[1].gates[0].target, 1);
});

// ---------------------------------------------------------------------------- delete rows

test('delete rows: free rows delete directly and renumber what is below', () => {
  const c = make(4, [col(CNOT(0, 3)), col(H(2))]);
  const plan = planDeleteRows(c, 1, 1);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  strictEqual(plan.circuit.numQubits, 3);
  deepStrictEqual([plan.circuit.columns[0].gates[0].target, plan.circuit.columns[1].gates[0].target], [2, 1]);
  const both = planDeleteRows(c, 1, 99);
  strictEqual(both.ok, false, 'q2 holds H');
});

test('delete rows: gates and sub-circuits touching the range are removed through an option that lists them', () => {
  const c = make(5, [col(CNOT(0, 4), box('Bell', 1, 2, true)), col(H(3)), col(X(1))]);
  const plan = planDeleteRows(c, 2, 4);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['delete']);
  ok(plan.reason.includes('2 gates') && plan.reason.includes("'Bell' (column 1)"));
  strictEqual(plan.options[0].circuit.numQubits, 2);
  strictEqual(boxes(plan.options[0].circuit).length, 0);
  deepStrictEqual(layoutOf(plan.options[0].circuit), ['', '', 'X']);
});

test('delete rows: at least one row must remain, and bad ranges are restricted', () => {
  const c = make(3, [col(H(0))]);
  strictEqual(planDeleteRows(c, 0, 2).options.length, 0);
  strictEqual(planDeleteRows(c, 0, 9).ok, false);
  strictEqual(planDeleteRows(c, 5, 6).ok, false);
  strictEqual(planDeleteRows(c, 2, 1).ok, false);
  strictEqual(planDeleteRows(make(1, []), 0, 0).ok, false);
});
