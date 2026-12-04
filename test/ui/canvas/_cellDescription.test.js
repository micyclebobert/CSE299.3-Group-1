import { test } from 'node:test';
import { strictEqual } from 'assert';
import { describeCell } from '../../../src/ui/canvas/_cellDescription.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';

const circuit = {
  numQubits: 3,
  columns: [{ gates: [{ name: 'X', target: 0, controls: [{ row: 2, on: true }] }] }, { gates: [] }],
};

test('describes a target, a control and an empty cell in one sentence', () => {
  const info = { X: { fullName: 'Pauli-X' } };
  strictEqual(describeCell(circuit, { column: 0, row: 0 }, info), 'Column 1, qubit row 0: Pauli-X on row 0, controlled by row 2.');
  strictEqual(describeCell(circuit, { column: 0, row: 2 }, info), 'Column 1, qubit row 2 (control dot here): Pauli-X on row 0, controlled by row 2.');
  strictEqual(describeCell(circuit, { column: 1, row: 1 }, info), 'Column 2, qubit row 1: empty.');
  strictEqual(describeCell(circuit, { column: 5, row: 1 }, info), 'Column 6, qubit row 1: empty.');
});

test('returns an empty string without a circuit or a valid cell', () => {
  strictEqual(describeCell(null, { column: 0, row: 0 }), '');
  strictEqual(describeCell(circuit, null), '');
  strictEqual(describeCell(circuit, { column: 0, row: 3 }), '');
  strictEqual(describeCell(circuit, { column: -1, row: 0 }), '');
});

test('describes a real Gate instance from a real Circuit', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 1, controls: [{ row: 0, on: true }] })] })] });
  const text = describeCell(circuit, { column: 0, row: 1 }, { X: { fullName: 'Pauli-X' } });
  strictEqual(text, 'Column 1, qubit row 1: Pauli-X on row 1, controlled by row 0.');
});
