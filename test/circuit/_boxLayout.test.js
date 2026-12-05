// Mirrors src/circuit/_boxLayout.js 1:1 (box widths, spans, conflicts).
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import {
  widthTable, boxSpan, isWideCollapsed, gridExtent, spanCover, columnWidths, scheduleWidth,
  layoutConflicts, blockedRows, gateAtCell, spansAcross, describeConflict,
} from '../../src/circuit/_boxLayout.js';

const col = (...gates) => new GateColumn({ gates });
const H = (t) => new Gate({ name: 'H', target: t });
const X = (t) => new Gate({ name: 'X', target: t });
const CNOT = (c, t) => new Gate({ name: 'CNOT', target: t, controls: [{ row: c, on: true }] });
const SWAP = (a, b) => new Gate({ name: 'SWAP', target: a, target2: b });
const box = (name, target, rowSpan, expanded = false) => new Gate({ subcircuit: name, target, rowSpan, expanded });
const hs = (n) => ({ numQubits: 1, columns: Array.from({ length: n }, () => col(H(0))) });

// W3: 3 steps, W1: 1 step, E: empty, Nest: [W3 box, W1 box] = 4 steps, Grow: expanded W3 inside a column -> 3.
const defs = () => ({
  W3: hs(3), W1: hs(1), E: { numQubits: 1, columns: [] },
  Nest: { numQubits: 1, columns: [col(box('W3', 0, 1)), col(box('W1', 0, 1))] },
});

test('widthTable counts steps, nests, and treats empty definitions as 0', () => {
  const w = widthTable(defs());
  strictEqual(w('W3'), 3);
  strictEqual(w('W1'), 1);
  strictEqual(w('E'), 0);
  strictEqual(w('Nest'), 4);
  strictEqual(w('Nest'), 4, 'memo returns the same');
  strictEqual(w('Missing'), 1, 'unknown counts as one step');
});

test('widthTable memo agrees with a fresh table and survives call order', () => {
  const a = widthTable(defs());
  const b = widthTable(defs());
  const order = ['Nest', 'W3', 'E', 'W1'];
  for (const n of order) a(n);
  for (const n of [...order].reverse()) strictEqual(b(n), a(n));
});

test('widthTable tolerates a cycle without looping', () => {
  const cyc = { A: { numQubits: 1, columns: [col(box('B', 0, 1))] }, B: { numQubits: 1, columns: [col(box('A', 0, 1))] } };
  strictEqual(typeof widthTable(cyc)('A'), 'number');
});

test('a collapsed box over an empty definition still takes one step', () => {
  const w = widthTable(defs());
  const cols = [col(box('E', 0, 1)), col(H(0))];
  deepStrictEqual(columnWidths(cols, w), [1, 1]);
  strictEqual(isWideCollapsed(cols[0].gates[0], w), false);
  strictEqual(boxSpan(box('E', 0, 1, true), w), 1);
});

test('boxSpan and isWideCollapsed', () => {
  const w = widthTable(defs());
  strictEqual(boxSpan(H(0), w), 1);
  strictEqual(boxSpan(box('W3', 0, 1), w), 1);
  strictEqual(boxSpan(box('W3', 0, 1, true), w), 3);
  strictEqual(boxSpan(box('Nest', 0, 1, true), w), 4);
  strictEqual(isWideCollapsed(box('W3', 0, 1), w), true);
  strictEqual(isWideCollapsed(box('W3', 0, 1, true), w), false);
  strictEqual(isWideCollapsed(box('W1', 0, 1), w), false);
  strictEqual(isWideCollapsed(H(0), w), false);
});

test('gridExtent includes spans running past the last stored column', () => {
  const w = widthTable(defs());
  strictEqual(gridExtent([], w), 0);
  strictEqual(gridExtent([col(H(0)), col(H(0))], w), 2);
  strictEqual(gridExtent([col(H(0)), col(box('W3', 0, 1, true))], w), 4);
  strictEqual(gridExtent([col(box('W3', 0, 1, true)), col(), col(), col(), col()], w), 5);
});

test('spanCover lists covering boxes after their anchor only', () => {
  const w = widthTable(defs());
  const b = box('W3', 0, 1, true);
  const cover = spanCover([col(b)], w);
  strictEqual(cover.length, 3);
  strictEqual(cover[0].length, 0);
  strictEqual(cover[1][0].gate, b);
  strictEqual(cover[1][0].column, 0);
  strictEqual(cover[2][0].gate, b);
});

test('columnWidths: empty uncovered 0, covered empty 1, wide collapsed W', () => {
  const w = widthTable(defs());
  const cols = [col(), col(box('W3', 0, 1, true)), col(), col(), col(), col(box('W3', 0, 1))];
  deepStrictEqual(columnWidths(cols, w), [0, 1, 1, 1, 0, 3]);
  strictEqual(scheduleWidth(cols, w), 6);
});

test('scheduleWidth equals the flattened schedule length (non-empty definitions)', () => {
  const D = new Circuit({ numQubits: 1, columns: [col(H(0)), col(X(0)), col(H(0))] });
  const cols = [col(H(1)), col(), col(box('D', 0, 1, true), X(1)), col(), col(), col(CNOT(0, 1)), col(box('D', 0, 1))];
  const c = new Circuit({ numQubits: 2, columns: cols, subcircuits: { D } });
  const w = widthTable(c.subcircuits);
  const sched = scheduleColumns(flattenCircuit(c));
  strictEqual(scheduleWidth(c.columns, w), sched.length + 0);
  strictEqual(Math.max(...sched.map((s) => s.virtualColumn)) + 1, sched.length);
});

test('scheduleWidth minus empty-step columns equals schedule length with empty definitions', () => {
  const E = new Circuit({ numQubits: 1, columns: [] });
  const c = new Circuit({ numQubits: 2, columns: [col(box('E', 0, 1, true)), col(H(1))], subcircuits: { E } });
  const w = widthTable(c.subcircuits);
  const sched = scheduleColumns(flattenCircuit(c));
  strictEqual(scheduleWidth(c.columns, w), 2);
  strictEqual(sched.length, 1, 'a step with no instructions yields no execution column');
});

test('layoutConflicts: shared kind', () => {
  const w = widthTable(defs());
  const b = box('W3', 0, 1);
  const o = H(1);
  const [c] = layoutConflicts([col(b, o)], w);
  strictEqual(c.kind, 'shared');
  strictEqual(c.owner, b);
  strictEqual(c.other, o);
  deepStrictEqual(c.rows, [1]);
  strictEqual(layoutConflicts([col(b), col(o)], w).length, 0);
});

test('layoutConflicts: inSpan kind', () => {
  const w = widthTable(defs());
  const long = box('W3', 0, 1, true);
  const wide = box('W3', 1, 1);
  const list = layoutConflicts([col(long), col(wide)], w);
  strictEqual(list.length, 1);
  strictEqual(list[0].kind, 'inSpan');
  strictEqual(list[0].owner, long);
  strictEqual(list[0].other, wide);
  strictEqual(list[0].otherColumn, 1);
  deepStrictEqual(list[0].rows, []);
});

test('layoutConflicts: span kind, including controls and target2 of plain gates', () => {
  const w = widthTable(defs());
  const long = box('W3', 1, 1, true);
  for (const g of [X(1), CNOT(1, 0), CNOT(0, 1), SWAP(0, 1)]) {
    const list = layoutConflicts([col(long), col(g)], w);
    strictEqual(list.length, 1, g.name);
    strictEqual(list[0].kind, 'span');
    deepStrictEqual(list[0].rows, [1]);
    strictEqual(layoutConflicts([col(long), col(CNOT(0, 2))], w).length, 0, 'other rows free');
  }
  strictEqual(layoutConflicts([col(long), col(), col(X(1))], w).length, 1);
  strictEqual(layoutConflicts([col(long), col(), col(), col(X(1))], w).length, 0, 'past the span');
});

test('layoutConflicts: a control row inside a multi-row span counts, a gate outside it does not', () => {
  const w = widthTable({ W3: { numQubits: 2, columns: [col(H(0)), col(H(0)), col(H(0))] } });
  const long = box('W3', 1, 2, true);
  strictEqual(layoutConflicts([col(long), col(CNOT(2, 0))], w).length, 1);
  strictEqual(layoutConflicts([col(long), col(CNOT(3, 0))], w).length, 0);
  strictEqual(layoutConflicts([col(long), col(X(0))], w).length, 0);
});

test('layoutConflicts: two expanded boxes on overlapping rows from different anchors, both directions', () => {
  const w = widthTable(defs());
  const a = box('W3', 0, 1, true);
  const b = box('W3', 0, 1, true);
  const forward = layoutConflicts([col(a), col(b)], w);
  ok(forward.some((c) => c.kind === 'span' && c.owner === a && c.other === b));
  const both = layoutConflicts([col(a), col(b), col()], w);
  ok(both.some((c) => c.owner === a && c.other === b));
  const reverse = layoutConflicts([col(a), col(box('W3', 0, 1, true))], w);
  ok(reverse.length > 0);
  strictEqual(layoutConflicts([col(a), col(), col(), col(b)], w).length, 0, 'adjacent after span is fine');
  strictEqual(layoutConflicts([col(a, box('W3', 1, 1, true))], w).length, 0, 'different rows in same column');
});

test('layoutConflicts: sub-circuits of different lengths share a region safely on separate rows', () => {
  const w = widthTable({ ...defs(), W2: hs(2) });
  const a = box('W3', 0, 1, true);
  const b = box('W2', 1, 1, true);
  deepStrictEqual(layoutConflicts([col(a, b)], w), []);
  const hit = layoutConflicts([col(a, b), col(X(1))], w);
  strictEqual(hit.length, 1);
  strictEqual(hit[0].owner, b);
  const hit2 = layoutConflicts([col(a, b), col(), col(X(1))], w);
  strictEqual(hit2.length, 0, 'W2 ends at column 2');
});

test('layoutConflicts: collapsed W=1 box shares its column freely', () => {
  const w = widthTable(defs());
  deepStrictEqual(layoutConflicts([col(box('W1', 0, 1), H(1))], w), []);
  deepStrictEqual(layoutConflicts([col(box('E', 0, 1), H(1))], w), []);
  deepStrictEqual(layoutConflicts([col(box('W3', 0, 1, true)), col(box('W1', 1, 1))], w), [], 'W=1 collapsed box on free row inside span');
});

test('layoutConflicts results are sorted by owner column then other column', () => {
  const w = widthTable(defs());
  const cols = [col(), col(box('W3', 0, 1), H(1)), col(box('W3', 0, 1, true)), col(X(0)), col(X(0))];
  const list = layoutConflicts(cols, w);
  const keys = list.map((c) => c.ownerColumn * 100 + c.otherColumn);
  deepStrictEqual(keys, [...keys].sort((x, y) => x - y));
  ok(list.length >= 3);
});

test('blockedRows: gate rows, spans, and every row for a wide collapsed column', () => {
  const w = widthTable(defs());
  const cols = [col(box('W3', 1, 1, true)), col(H(0)), col(), col(box('W3', 0, 1)), col(CNOT(0, 2))];
  deepStrictEqual([...blockedRows(cols, w, 0, 3)], [1]);
  deepStrictEqual([...blockedRows(cols, w, 1, 3)].sort(), [0, 1]);
  deepStrictEqual([...blockedRows(cols, w, 2, 3)], [1]);
  deepStrictEqual([...blockedRows(cols, w, 3, 3)].sort(), [0, 1, 2]);
  deepStrictEqual([...blockedRows(cols, w, 4, 3)].sort(), [0, 2]);
  deepStrictEqual([...blockedRows(cols, w, 9, 3)], []);
});

test('gateAtCell returns the anchor for span cells and null when empty', () => {
  const w = widthTable(defs());
  const long = box('W3', 1, 1, true);
  const h = H(0);
  const cols = [col(long, h)];
  strictEqual(gateAtCell(cols, w, 0, 1).gate, long);
  strictEqual(gateAtCell(cols, w, 0, 0).gate, h);
  const span = gateAtCell(cols, w, 2, 1);
  strictEqual(span.gate, long);
  strictEqual(span.column, 0);
  strictEqual(gateAtCell(cols, w, 2, 0), null);
  strictEqual(gateAtCell(cols, w, 3, 1), null);
  strictEqual(gateAtCell(cols, w, 5, 1), null);
});

test('spansAcross excludes the anchor and the first column after the span', () => {
  const w = widthTable(defs());
  const long = box('W3', 0, 1, true);
  const cols = [col(), col(long)];
  strictEqual(spansAcross(cols, w, 1).length, 0, 'at == anchor');
  strictEqual(spansAcross(cols, w, 2).length, 1);
  strictEqual(spansAcross(cols, w, 3).length, 1);
  strictEqual(spansAcross(cols, w, 4).length, 0, 'at == anchor + span');
  strictEqual(spansAcross(cols, w, 2)[0].gate, long);
  strictEqual(spansAcross(cols, w, 2)[0].column, 1);
  strictEqual(spansAcross(cols, w, 2)[0].span, 3);
  strictEqual(spansAcross([col(box('W1', 0, 1, true))], w, 1).length, 0);
});

test('describeConflict mentions names and 1-based columns for each kind', () => {
  const w = widthTable(defs());
  const long = box('W3', 0, 1, true);
  const span = layoutConflicts([col(long), col(X(0))], w)[0];
  const sText = describeConflict(span, w);
  ok(sText.includes("'W3'") && sText.includes("'X'") && sText.includes('2') && sText.includes('1'), sText);
  ok(sText.includes('1–3'), sText);
  const shared = layoutConflicts([col(H(1), box('W3', 0, 1))], w)[0];
  const shText = describeConflict(shared, w);
  ok(shText.includes("'W3'") && shText.includes("'H'") && shText.includes('column 1'), shText);
  const inSpan = layoutConflicts([col(long), col(box('W3', 1, 1))], w)[0];
  const inText = describeConflict(inSpan, w);
  ok(inText.includes('column 2') && inText.includes('1–3'), inText);
});
