// =============================================================================
// test/circuit/Flatten.test.js
// -----------------------------------------------------------------------------
// Mirrors src/circuit/Flatten.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws, ok } from 'assert';
import { Flatten, flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { widthTable, scheduleWidth } from '../../src/circuit/_boxLayout.js';
import { mulberry32 } from '../helpers/mulberry32.js';
import { randomCircuit } from '../helpers/randomCircuit.js';

test('Flatten class exists and wraps flattenCircuit', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 1, columns: [column] });
  const instrs = Flatten.flattenCircuit(circuit);
  strictEqual(instrs.length, 1);
  strictEqual(instrs[0].gateId, 'H');
});

test('flattenCircuit emits instructions in column order', () => {
  const c1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const c2 = new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] });
  const circuit = new Circuit({ numQubits: 1, columns: [c1, c2] });
  const instrs = flattenCircuit(circuit);
  strictEqual(instrs.length, 2);
  strictEqual(instrs[0].virtualColumn, 0);
  strictEqual(instrs[1].virtualColumn, 1);
  strictEqual(instrs[0].column, 0);
  strictEqual(instrs[1].column, 1);
});

test('scheduleColumns groups by virtualColumn', () => {
  const instrs = [
    { gateId: 'H', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 0, subcircuit: undefined },
    { gateId: 'X', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 0, subcircuit: undefined },
    { gateId: 'H', target: 1, controls: [], thetaRad: undefined, column: 1, virtualColumn: 1, subcircuit: undefined },
  ];
  const cols = scheduleColumns(instrs);
  strictEqual(cols.length, 2);
  strictEqual(cols[0].virtualColumn, 0);
  strictEqual(cols[0].instructions.length, 2);
  strictEqual(cols[1].virtualColumn, 1);
  strictEqual(cols[1].instructions.length, 1);
});

test('scheduleColumns sorts ascending by virtualColumn', () => {
  const instrs = [
    { gateId: 'H', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 2, subcircuit: undefined },
    { gateId: 'X', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 0, subcircuit: undefined },
  ];
  const cols = scheduleColumns(instrs);
  strictEqual(cols[0].virtualColumn, 0);
  strictEqual(cols[1].virtualColumn, 2);
});

test('scheduleColumns throws on invalid virtualColumn', () => {
  let threw = false;
  try {
    scheduleColumns([{ gateId: 'H', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: NaN, subcircuit: undefined }]);
  } catch { threw = true; }
  strictEqual(threw, true);
});

const col = (...gates) => new GateColumn({ gates });
const H = (t) => new Gate({ name: 'H', target: t });
const CNOT = (c, t) => new Gate({ name: 'CNOT', target: t, controls: [{ row: c, on: true }] });
const box = (name, target, rowSpan) => new Gate({ subcircuit: name, target, rowSpan });
const bell = () => new Circuit({ numQubits: 2, columns: [col(H(0)), col(CNOT(0, 1))] });

test('flattenCircuit shifts a box\'s inner rows to where the box sits', () => {
  const circuit = new Circuit({
    numQubits: 4,
    columns: [col(box('Bell', 2, 2))],
    subcircuits: { Bell: bell() },
  });
  const instrs = flattenCircuit(circuit);
  strictEqual(instrs.length, 2);
  strictEqual(instrs[0].gateId, 'H');
  strictEqual(instrs[0].target, 2);
  strictEqual(instrs[0].virtualColumn, 0);
  strictEqual(instrs[0].column, 0);
  strictEqual(instrs[0].subcircuit, 'Bell');
  strictEqual(instrs[1].gateId, 'CNOT');
  strictEqual(instrs[1].target, 3);
  strictEqual(instrs[1].controls[0].row, 2);
  strictEqual(instrs[1].virtualColumn, 1);
  strictEqual(instrs[1].column, 0);
});

test('flattenCircuit expands two levels of nesting with a breadcrumb path', () => {
  const mid = new Circuit({
    numQubits: 3,
    columns: [col(box('Bell', 1, 2))],
    subcircuits: { Bell: bell() },
  });
  const circuit = new Circuit({
    numQubits: 4,
    columns: [col(box('Mid', 1, 3)), col(H(0))],
    subcircuits: { Mid: mid, Bell: bell() },
  });
  const instrs = flattenCircuit(circuit);
  strictEqual(instrs.length, 3);
  strictEqual(instrs[0].subcircuit, 'Mid/Bell');
  strictEqual(instrs[0].target, 2);
  strictEqual(instrs[1].target, 3);
  strictEqual(instrs[1].controls[0].row, 2);
  strictEqual(instrs[2].gateId, 'H');
  strictEqual(instrs[2].subcircuit, undefined);
  strictEqual(instrs[2].column, 1);
  strictEqual(instrs[2].virtualColumn, 2);
});

test('gates of one top-level column share a virtual column', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [col(H(0), new Gate({ name: 'X', target: 1 }))] });
  const instrs = flattenCircuit(circuit);
  strictEqual(instrs.length, 2);
  strictEqual(instrs[0].virtualColumn, 0);
  strictEqual(instrs[1].virtualColumn, 0);
  strictEqual(scheduleColumns(instrs).length, 1);
});

test('a collapsed multi-step box needs its column to itself', () => {
  throws(() => new Circuit({
    numQubits: 3,
    columns: [col(box('Bell', 0, 2), new Gate({ name: 'X', target: 2 })), col(H(2))],
    subcircuits: { Bell: bell() },
  }), /layout conflict/);
});

test('an expanded box runs one inner step per grid column; gates beside it run in parallel', () => {
  const circuit = new Circuit({
    numQubits: 3,
    columns: [col(new Gate({ subcircuit: 'Bell', target: 0, rowSpan: 2, expanded: true }), new Gate({ name: 'X', target: 2 })), col(H(2)), col(H(2))],
    subcircuits: { Bell: bell() },
  });
  const instrs = flattenCircuit(circuit);
  const inner = instrs.filter((i) => i.subcircuit === 'Bell');
  deepStrictEqual(inner.map((i) => [i.column, i.virtualColumn]), [[0, 0], [1, 1]]);
  const plain = instrs.filter((i) => i.subcircuit === undefined);
  deepStrictEqual(plain.map((i) => [i.gateId, i.column, i.virtualColumn]), [['X', 0, 0], ['H', 1, 1], ['H', 2, 2]]);
  const order = instrs.map((i) => i.virtualColumn);
  deepStrictEqual(order, [...order].sort((a, b) => a - b), 'the 1D list stays in step order');
});

test('empty columns consume no virtual column', () => {
  const circuit = new Circuit({ numQubits: 1, columns: [col(H(0)), col(), col(H(0))] });
  const instrs = flattenCircuit(circuit);
  strictEqual(instrs[1].column, 2);
  strictEqual(instrs[1].virtualColumn, 1);
});

test('scheduleColumns handles non-sequential virtualColumns with gaps', () => {
  const instrs = [
    { gateId: 'H', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 0, subcircuit: undefined },
    { gateId: 'X', target: 0, controls: [], thetaRad: undefined, column: 0, virtualColumn: 2, subcircuit: undefined },
    { gateId: 'Z', target: 0, controls: [], thetaRad: undefined, column: 1, virtualColumn: 5, subcircuit: undefined },
  ];
  const cols = scheduleColumns(instrs);
  strictEqual(cols.length, 3);
  strictEqual(cols[0].virtualColumn, 0);
  strictEqual(cols[0].instructions.length, 1);
  strictEqual(cols[1].virtualColumn, 2);
  strictEqual(cols[1].instructions.length, 1);
  strictEqual(cols[2].virtualColumn, 5);
  strictEqual(cols[2].instructions.length, 1);
});

// ---------------------------------------------------------------------------
// Nested expanded / collapsed boxes
// ---------------------------------------------------------------------------

const xbox = (name, target, rowSpan = 1, expanded = true) => new Gate({ subcircuit: name, target, rowSpan, expanded });
const X = (t) => new Gate({ name: 'X', target: t });
// B: two steps (H then X) on one row.
const B = () => new Circuit({ numQubits: 1, columns: [col(H(0)), col(X(0))] });
const withDefs = (numQubits, columns, subcircuits) => new Circuit({ numQubits, columns, subcircuits });
const cv = (instrs) => instrs.map((i) => [i.gateId, i.column, i.virtualColumn]);

test('expanded box inside a collapsed box reports the anchor column for every inner instruction', () => {
  const O = withDefs(1, [col(xbox('B', 0))], { B: B() });
  const c = withDefs(1, [col(box('O', 0, 1)), col(H(0))], { B: B(), O });
  const instrs = flattenCircuit(c);
  deepStrictEqual(cv(instrs), [['H', 0, 0], ['X', 0, 1], ['H', 1, 2]]);
  deepStrictEqual(scheduleColumns(instrs).map((s) => s.virtualColumn), [0, 1, 2], 'virtual columns contiguous');
});

test('collapsed box inside an expanded box spreads its steps over the covered columns', () => {
  const O = withDefs(1, [col(box('B', 0, 1))], { B: B() });
  const c = withDefs(1, [col(xbox('O', 0)), col(), col(H(0))], { B: B(), O });
  deepStrictEqual(cv(flattenCircuit(c)), [['H', 0, 0], ['X', 1, 1], ['H', 2, 2]]);
});

test('expanded box inside an expanded box uses anchor plus inner virtual column', () => {
  const O = withDefs(1, [col(H(0)), col(xbox('B', 0))], { B: B() });
  const c = withDefs(1, [col(), col(xbox('O', 0)), col(), col(), col(X(0))], { B: B(), O });
  const instrs = flattenCircuit(c);
  deepStrictEqual(cv(instrs), [['H', 1, 0], ['H', 2, 1], ['X', 3, 2], ['X', 4, 3]]);
  for (const i of instrs.filter((x) => x.subcircuit !== undefined)) strictEqual(i.column - 1, i.virtualColumn, 'anchor + inner virtual column');
});

test('multiple instances of one definition at different anchors', () => {
  const c = withDefs(3, [col(xbox('B', 0), xbox('B', 2)), col(), col(xbox('B', 1)), col(H(0))], { B: B() });
  const instrs = flattenCircuit(c);
  const byRow = (row) => instrs.filter((i) => i.target === row).map((i) => [i.gateId, i.column, i.virtualColumn]);
  deepStrictEqual(byRow(0).slice(0, 2), [['H', 0, 0], ['X', 1, 1]]);
  deepStrictEqual(byRow(2), [['H', 0, 0], ['X', 1, 1]]);
  deepStrictEqual(byRow(1), [['H', 2, 2], ['X', 3, 3]]);
  strictEqual(instrs.length, 7);
});

test('1D instruction order is non-decreasing in virtualColumn and keeps column order for plain gates', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const c = randomCircuit(mulberry32(seed), { subcircuits: true, maxPerColumn: 4 });
    const instrs = flattenCircuit(c);
    const vcs = instrs.map((i) => i.virtualColumn);
    deepStrictEqual(vcs, [...vcs].sort((a, b) => a - b), `seed ${seed}`);
    const plain = instrs.filter((i) => i.subcircuit === undefined);
    const expected = c.columns.flatMap((column, ci) => column.gates.filter((g) => g.subcircuit === undefined).map((g) => [g.name, ci]));
    deepStrictEqual(plain.map((i) => [i.gateId, i.column]), expected, `seed ${seed}: stable order`);
  }
});

test('scheduleColumns length equals the schedule width minus steps with no instructions', () => {
  const E = withDefs(1, [], {});
  const fixtures = [
    withDefs(2, [col(xbox('E', 0)), col(H(1))], { E }),
    withDefs(2, [col(box('E', 0, 1)), col(), col(box('E', 1, 1), H(0))], { E }),
    withDefs(1, [col(xbox('B', 0)), col(), col(), col(H(0))], { B: B() }),
  ];
  for (let seed = 1; seed <= 60; seed++) fixtures.push(randomCircuit(mulberry32(seed), { subcircuits: true }));
  for (const c of fixtures) {
    const width = scheduleWidth(c.columns, widthTable(c.subcircuits));
    const instrs = flattenCircuit(c);
    const present = new Set(instrs.map((i) => i.virtualColumn));
    let empty = 0;
    for (let v = 0; v < width; v++) if (!present.has(v)) empty++;
    strictEqual(scheduleColumns(instrs).length, width - empty);
    ok(Math.max(-1, ...present) < width);
  }
});
