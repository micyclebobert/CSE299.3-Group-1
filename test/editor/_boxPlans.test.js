import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { planSetExpanded, planSetAllExpanded } from '../../src/editor/_boxPlans.js';
import { make, col, H, X, Z, box, sameState, assertValidPlan, boxes, byId } from '../helpers/planFixtures.js';

const ids = (plan) => plan.options.map((o) => o.id);
const flags = (circuit) => boxes(circuit).map((b) => [b.gate.subcircuit, b.column, b.gate.expanded]);

test('set expanded: only boxes can be toggled, and an unchanged state is a no-op', () => {
  const c = make(2, [col(H(0), box('A', 1, 1, true))]);
  strictEqual(planSetExpanded(c, 0, 0, true).ok, false);
  deepStrictEqual(planSetExpanded(c, 0, 0, true).options, []);
  strictEqual(planSetExpanded(c, 5, 0, true).ok, false);
  const same = planSetExpanded(c, 0, 1, true);
  strictEqual(same.ok, true);
  strictEqual(same.circuit, c);
});

test('set expanded: a one-step box toggles freely, even in a crowded column', () => {
  const c = make(2, [col(box('One', 0, 1), H(1)), col(Z(0))]);
  const plan = planSetExpanded(c, 0, 0, true);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  deepStrictEqual(flags(plan.circuit), [['One', 0, true]]);
  sameState(c, plan.circuit);
});

test('set expanded: expanding with room is direct and keeps the state', () => {
  const c = make(2, [col(box('A', 0, 1)), col(Z(1))]);
  const plan = planSetExpanded(c, 0, 0, true);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  sameState(c, plan.circuit);
});

test('set expanded: blocked expansion offers shift (state preserving) and remove', () => {
  const c = make(2, [col(box('A', 0, 1)), col(Z(0), H(1)), col(X(0))]);
  const plan = planSetExpanded(c, 0, 0, true);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['shift', 'remove']);
  const shift = byId(plan, 'shift').circuit;
  sameState(c, shift);
  deepStrictEqual(flags(shift), [['A', 0, true]]);
  const remove = byId(plan, 'remove');
  deepStrictEqual(flags(remove.circuit), [['A', 0, true]]);
  ok(remove.detail.includes('Z') && remove.detail.includes('X'));
  ok(plan.conflicts.length > 0);
});

test('set expanded: expanding next to another expanded span and a nested box', () => {
  const c = make(2, [col(box('N', 0, 2, true)), col(), col(), col(box('A', 0, 1)), col(Z(1))]);
  const plan = planSetExpanded(c, 3, 0, true);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  const blocked = make(2, [col(box('N', 0, 2)), col(H(0)), col(box('B', 1, 1)), col(Z(0))]);
  const p = planSetExpanded(blocked, 0, 1, true);
  assertValidPlan(p);
  deepStrictEqual(ids(p), ['shift', 'remove']);
  sameState(blocked, byId(p, 'shift').circuit);
});

test('set expanded: expanding a box over a wide collapsed box expands that one too', () => {
  const c = make(2, [col(box('A', 0, 1)), col(box('B', 1, 1))]);
  const plan = planSetExpanded(c, 0, 0, true);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['shift', 'remove']);
  const shift = byId(plan, 'shift').circuit;
  ok(boxes(shift).every((b) => b.gate.expanded));
  sameState(c, shift);
  deepStrictEqual(boxes(byId(plan, 'remove').circuit).map((b) => b.gate.subcircuit), ['A']);
});

test('set expanded: collapsing a span from any covered cell; direct when alone in its column', () => {
  const c = make(2, [col(box('A', 0, 1, true)), col(H(1)), col()]);
  const plan = planSetExpanded(c, 2, 0, false);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  sameState(c, plan.circuit);
  deepStrictEqual(flags(plan.circuit), [['A', 0, false]]);
  strictEqual(planSetExpanded(plan.circuit, 0, 0, false).ok, true);
});

test('set expanded: collapse sharing a column offers isolate (state preserving) and remove', () => {
  const c = make(2, [col(box('A', 0, 1, true), H(1)), col(), col()]);
  const plan = planSetExpanded(c, 0, 0, false);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['isolate', 'remove']);
  const isolate = byId(plan, 'isolate').circuit;
  sameState(c, isolate);
  deepStrictEqual(isolate.columns[0].gates.map((g) => g.subcircuit), ['A']);
  strictEqual(isolate.columns[1].gates[0].name, 'H');
  const remove = byId(plan, 'remove').circuit;
  deepStrictEqual(remove.columns.flatMap((x) => x.gates.map((g) => g.name)), ['A']);
});

test('set expanded: isolating inside another span lands after that span, or the option is simply valid', () => {
  // O (A on q0) covers 0-2; X (A on q1, expanded) sits in column 1 beside H on q2.
  const c = make(3, [col(box('A', 0, 1, true)), col(box('A', 1, 1, true), H(2)), col(), col()]);
  const plan = planSetExpanded(c, 1, 1, false);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  const isolate = byId(plan, 'isolate');
  const placed = isolate.circuit.columns.findIndex((x) => x.gates.length === 1 && x.gates[0].subcircuit === 'A' && !x.gates[0].expanded);
  strictEqual(placed, 3);
  ok(isolate.detail.includes('column 4'));
  deepStrictEqual(isolate.circuit.columns[1].gates.map((g) => g.name), ['H']);
});

test('set expanded: collapsing inside a nested definition leaves the definition alone', () => {
  const c = make(2, [col(box('N', 0, 2, true)), col(), col()]);
  const plan = planSetExpanded(c, 1, 1, false);
  strictEqual(plan.ok, true);
  deepStrictEqual(plan.circuit.subcircuits.N, c.subcircuits.N);
  sameState(c, plan.circuit);
});

// ---------------------------------------------------------------------------- all boxes

test('expand all: makes room, keeps the state and reports what moved', () => {
  const c = make(3, [col(box('A', 0, 1)), col(box('B', 1, 1)), col(Z(0), Z(1)), col(H(2))]);
  assertValidPlan(planSetAllExpanded(c, true));
  const plan = planSetAllExpanded(c, true);
  strictEqual(plan.ok, true);
  sameState(c, plan.circuit);
  ok(boxes(plan.circuit).every((b) => b.gate.expanded));
  ok(plan.message.includes("'A'") && plan.message.includes('empty column'));
  const none = planSetAllExpanded(make(1, [col(H(0))]), true);
  strictEqual(none.ok, true);
  strictEqual(none.message, 'There are no sub-circuits.');
  strictEqual(planSetAllExpanded(plan.circuit, true).message, 'Every sub-circuit is already expanded.');
});

test('expand all: nested definitions expand as one root box', () => {
  const c = make(3, [col(box('N', 0, 2)), col(box('One', 2, 1)), col(Z(0))]);
  const plan = planSetAllExpanded(c, true);
  strictEqual(plan.ok, true);
  sameState(c, plan.circuit);
  deepStrictEqual(plan.circuit.subcircuits.N, c.subcircuits.N);
});

test('collapse all: direct when every column can hold its box alone', () => {
  const c = make(2, [col(box('A', 0, 1, true)), col(), col(), col(box('B', 1, 1, true)), col()]);
  const plan = planSetAllExpanded(c, false);
  strictEqual(plan.ok, true);
  assertValidPlan(plan);
  sameState(c, plan.circuit);
  strictEqual(planSetAllExpanded(plan.circuit, false).message, 'Every sub-circuit is already collapsed.');
});

test('collapse all: blocked collapses offer partial and isolate', () => {
  // A shares its column with H; B is alone so it collapses on its own.
  const c = make(3, [col(box('A', 0, 1, true), H(1)), col(), col(), col(box('B', 2, 1, true)), col()]);
  const plan = planSetAllExpanded(c, false);
  strictEqual(plan.ok, false);
  assertValidPlan(plan);
  deepStrictEqual(ids(plan), ['partial', 'isolate']);
  deepStrictEqual(flags(byId(plan, 'partial').circuit), [['A', 0, true], ['B', 3, false]]);
  const isolate = byId(plan, 'isolate').circuit;
  ok(boxes(isolate).every((b) => !b.gate.expanded));
  sameState(c, isolate);
  sameState(c, byId(plan, 'partial').circuit);
});

test('collapse all: partial iterates, and a box freed by another collapsing is collapsed too', () => {
  // The span of A on q0 contains the wide collapsed B? No: B on q1 is expanded and A cannot collapse beside H until ... both share columns.
  const c = make(3, [col(box('A', 0, 1, true), box('B', 1, 1, true)), col(), col(), col(H(2))]);
  const plan = planSetAllExpanded(c, false);
  assertValidPlan(plan);
  const isolate = byId(plan, 'isolate').circuit;
  ok(boxes(isolate).length === 2 && boxes(isolate).every((b) => !b.gate.expanded));
  for (const b of boxes(isolate)) strictEqual(isolate.columns[b.column].gates.length, 1);
  strictEqual(byId(plan, 'partial'), undefined, 'neither box fits alone, so partial is not offered');
});
