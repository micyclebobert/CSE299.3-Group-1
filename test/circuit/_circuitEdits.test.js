import { test } from 'node:test';
import { deepStrictEqual, strictEqual, throws, ok } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { insertRowAt, removeRowAt, insertColumnAt, removeColumnAt, rowIsFree, shiftGate, trimEmptiedTail } from '../../src/circuit/_circuitEdits.js';

const col = (...gates) => new GateColumn({ gates });
const inner = new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'H', target: 0 }))] });
const sample = () => new Circuit({
  numQubits: 4,
  columns: [
    col(new Gate({ name: 'X', target: 2, controls: [{ row: 0, on: false }] })),
    col(new Gate({ subcircuit: 'B', target: 2, rowSpan: 2 })),
    col(new Gate({ name: 'SWAP', target: 1, target2: 3 })),
  ],
  subcircuits: { B: inner },
});

test('insertRowAt shifts targets, controls, target2 and boxes at or below the row', () => {
  const next = insertRowAt(sample(), 1);
  strictEqual(next.numQubits, 5);
  const x = next.columns[0].gates[0];
  strictEqual(x.target, 3);
  deepStrictEqual(x.controls, [{ row: 0, on: false }]);
  strictEqual(next.columns[1].gates[0].target, 3);
  strictEqual(next.columns[1].gates[0].rowSpan, 2);
  const swap = next.columns[2].gates[0];
  deepStrictEqual([swap.target, swap.target2], [2, 4]);
  ok(next.subcircuits.B.isEqualTo(inner));
});

test('insertRowAt at the end adds an empty last row and refuses to split a box', () => {
  const next = insertRowAt(sample(), 4);
  strictEqual(next.numQubits, 5);
  ok(next.columns[0].isEqualTo(sample().columns[0]));
  throws(() => insertRowAt(sample(), 3), /inside subcircuit/);
  throws(() => insertRowAt(sample(), 6), RangeError);
  strictEqual(insertRowAt(sample(), 2).columns[1].gates[0].target, 3);
});

test('removeRowAt renumbers rows below and refuses used rows', () => {
  const c = new Circuit({ numQubits: 4, columns: [col(new Gate({ name: 'CNOT', target: 3, controls: [{ row: 0, on: true }] }))] });
  const next = removeRowAt(c, 1);
  strictEqual(next.numQubits, 3);
  strictEqual(next.columns[0].gates[0].target, 2);
  ok(rowIsFree(c, 1));
  throws(() => removeRowAt(c, 0), /uses it/);
  throws(() => removeRowAt(c, 3), /uses it/);
  throws(() => removeRowAt(sample(), 3), /uses it/);
  throws(() => removeRowAt(c, 9), RangeError);
  throws(() => removeRowAt(new Circuit({ numQubits: 1, columns: [] }), 0), /last/);
});

test('insert then remove the same row restores the circuit', () => {
  const c = sample();
  ok(removeRowAt(insertRowAt(c, 1), 1).isEqualTo(c));
});

test('insertColumnAt and removeColumnAt edit by position', () => {
  const c = sample();
  const added = insertColumnAt(c, 1);
  strictEqual(added.columns.length, 4);
  strictEqual(added.columns[1].gates.length, 0);
  ok(added.columns[2].isEqualTo(c.columns[1]));
  strictEqual(insertColumnAt(c, 3).columns.length, 4);
  ok(removeColumnAt(added, 1).isEqualTo(c));
  strictEqual(removeColumnAt(c, 0).columns.length, 2);
  throws(() => removeColumnAt(c, 3), RangeError);
  throws(() => insertColumnAt(c, 9), RangeError);
});

test('shiftGate moves a gate by a row delta', () => {
  const g = shiftGate(new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }), 2);
  strictEqual(g.target, 3);
  deepStrictEqual(g.controls, [{ row: 2, on: true }]);
});

test('trimEmptiedTail drops trailing columns the edit emptied, keeps ones that were already empty', () => {
  const x = new Gate({ name: 'X', target: 0 });
  const before = new Circuit({ numQubits: 2, columns: [col(x), col(x), col()] });
  const emptied = before.withColumns([col(x), col(), col()]);
  strictEqual(trimEmptiedTail(before, emptied), emptied, 'the last column was already empty, so the end stays after it');
  const lastRemoved = new Circuit({ numQubits: 2, columns: [col(x), col(x)] });
  const after = lastRemoved.withColumns([col(x), col()]);
  strictEqual(trimEmptiedTail(lastRemoved, after).columns.length, 1);
  strictEqual(trimEmptiedTail(lastRemoved, lastRemoved.withColumns([col(), col()])).columns.length, 0);
  strictEqual(trimEmptiedTail(lastRemoved, lastRemoved), lastRemoved, 'nothing emptied: same instance');
  const grown = lastRemoved.withColumns([col(x), col(x), col(x)]);
  strictEqual(trimEmptiedTail(lastRemoved, grown), grown);
});
