import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { columnUsedRows, controlOwnerAt, cycleControlList, moveControlList } from '../../src/editor/_controlEdit.js';

const column = new GateColumn({ gates: [new Gate({ name: 'X', target: 2, controls: [{ row: 0, on: true }] }), new Gate({ name: 'H', target: 4 })] });

test('columnUsedRows covers targets and controls; null column is empty', () => {
  deepStrictEqual([...columnUsedRows(column)].sort(), [0, 2, 4]);
  strictEqual(columnUsedRows(null).size, 0);
});

test('controlOwnerAt finds the gate owning a control dot', () => {
  strictEqual(controlOwnerAt(column, 0).name, 'X');
  strictEqual(controlOwnerAt(column, 1), null);
  strictEqual(controlOwnerAt(null, 0), null);
});

test('cycleControlList goes none -> control -> anti-control -> none', () => {
  const added = cycleControlList([], 1);
  deepStrictEqual(added, [{ row: 1, on: true }]);
  const flipped = cycleControlList(added, 1);
  deepStrictEqual(flipped, [{ row: 1, on: false }]);
  deepStrictEqual(cycleControlList(flipped, 1), []);
});

test('moveControlList moves one control and keeps its state', () => {
  deepStrictEqual(moveControlList([{ row: 0, on: false }, { row: 1, on: true }], 0, 3), [{ row: 3, on: false }, { row: 1, on: true }]);
});
