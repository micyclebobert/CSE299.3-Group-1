// =============================================================================
// test/circuit/Flatten.test.js
// -----------------------------------------------------------------------------
// Mirrors src/circuit/Flatten.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { Flatten, flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';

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

test('a column holding a box widens to the box schedule; plain gates run in its first virtual column', () => {
  const circuit = new Circuit({
    numQubits: 3,
    columns: [col(box('Bell', 0, 2), new Gate({ name: 'X', target: 2 })), col(H(2))],
    subcircuits: { Bell: bell() },
  });
  const instrs = flattenCircuit(circuit);
  const x = instrs.find((i) => i.gateId === 'X');
  strictEqual(x.virtualColumn, 0);
  const last = instrs[instrs.length - 1];
  strictEqual(last.column, 1);
  strictEqual(last.virtualColumn, 2);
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
