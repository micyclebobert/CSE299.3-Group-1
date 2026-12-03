// Circuit.test.js - Tests for Circuit class
// Mirrors src/circuit/Circuit.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';

test('Circuit constructor creates circuit with valid numQubits and columns', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(circuit.numQubits, 2);
  strictEqual(circuit.columns.length, 1);
});

test('Circuit constructor throws on invalid numQubits (non-integer', () => {
  let threw = false;
  try { new Circuit({ numQubits: 1.5, columns: [] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit constructor throws on invalid numQubits (zero)', () => {
  let threw = false;
  try { new Circuit({ numQubits: 0, columns: [] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit constructor throws on invalid numQubits (negative)', () => {
  let threw = false;
  try { new Circuit({ numQubits: -1, columns: [] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit constructor throws on non-array columns', () => {
  let threw = false;
  try { new Circuit({ numQubits: 2, columns: 'invalid' }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit constructor throws when column is not a GateColumn instance', () => {
  let threw = false;
  try { new Circuit({ numQubits: 2, columns: [{}] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit numQubits getter returns stored value', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] });
  const circuit = new Circuit({ numQubits: 3, columns: [column] });
  strictEqual(circuit.numQubits, 3);
});

test('Circuit columns getter returns stored columns', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(circuit.columns.length, 1);
});

test('Circuit isEqualTo returns true for identical circuits', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit1 = new Circuit({ numQubits: 2, columns: [column] });
  const circuit2 = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(circuit1.isEqualTo(circuit2), true);
});

test('Circuit isEqualTo returns false when numQubits differs', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit1 = new Circuit({ numQubits: 2, columns: [column] });
  const circuit2 = new Circuit({ numQubits: 3, columns: [column] });
  strictEqual(circuit1.isEqualTo(circuit2), false);
});

test('Circuit isEqualTo returns false when gates differ (same column count)', () => {
  const column1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const column2 = new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] });
  const circuit1 = new Circuit({ numQubits: 2, columns: [column1] });
  const circuit2 = new Circuit({ numQubits: 2, columns: [column2] });
  strictEqual(circuit1.isEqualTo(circuit2), false);
});

test('Circuit isEqualTo returns false when columns length differs', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit1 = new Circuit({ numQubits: 2, columns: [column] });
  const circuit2 = new Circuit({ numQubits: 2, columns: [column, column] });
  strictEqual(circuit1.isEqualTo(circuit2), false);
});

test('Circuit isEqualTo returns false when not a Circuit instance', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  strictEqual(circuit.isEqualTo('not a circuit'), false);
  strictEqual(circuit.isEqualTo(null), false);
  strictEqual(circuit.isEqualTo(undefined), false);
});

test('Circuit withColumnAt returns new Circuit without mutating original', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const newColumn = new GateColumn({ gates: [new Gate({ name: 'X', target: 1 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const updated = circuit.withColumnAt(1, newColumn);
  strictEqual(updated !== circuit, true);
  strictEqual(circuit.columns.length, 1);
  strictEqual(updated.columns.length, 2);
  strictEqual(updated.columns[1], newColumn);
});

test('Circuit withColumnAt inserts at index 0', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const newColumn = new GateColumn({ gates: [new Gate({ name: 'X', target: 1 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const updated = circuit.withColumnAt(0, newColumn);
  strictEqual(updated.columns.length, 2);
  strictEqual(updated.columns[0], newColumn);
  strictEqual(updated.columns[1], column);
});

test('Circuit withColumnAt appends at index equal to columns length', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const newColumn = new GateColumn({ gates: [new Gate({ name: 'X', target: 1 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const updated = circuit.withColumnAt(1, newColumn);
  strictEqual(updated.columns.length, 2);
  strictEqual(updated.columns[0], column);
  strictEqual(updated.columns[1], newColumn);
});

test('Circuit withColumnAt throws on non-GateColumn', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  let threw = false;
  try { circuit.withColumnAt(0, {}); } catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Circuit withColumnAt throws on out-of-range index', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  let threw = false;
  try { circuit.withColumnAt(5, new GateColumn({ gates: [] })); } catch (e) { threw = e instanceof RangeError; }
  strictEqual(threw, true);
});

test('Circuit withRows returns new Circuit without mutating original', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const updated = circuit.withRows(3);
  strictEqual(updated !== circuit, true);
  strictEqual(circuit.numQubits, 2);
  strictEqual(updated.numQubits, 3);
  strictEqual(updated.columns.length, 1);
});

test('Circuit withRows throws on invalid numQubits', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  let threw = false;
  try { circuit.withRows(0); } catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});
test('Circuit rejects gates whose rows are at or past numQubits', () => {
  const col = (...gates) => new GateColumn({ gates });
  const bad = (gate, n, pattern) => {
    let error = null;
    try { new Circuit({ numQubits: n, columns: [col(gate)] }); } catch (e) { error = e; }
    strictEqual(error instanceof RangeError && pattern.test(error.message), true, `expected ${pattern}, got ${error}`);
  };
  bad(new Gate({ name: 'H', target: 5 }), 2, /gate 'H' uses row 5 but the circuit has only 2 rows/);
  bad(new Gate({ name: 'H', target: 2 }), 2, /row 2/);
  bad(new Gate({ name: 'SWAP', target: 0, target2: 3 }), 3, /row 3/);
  bad(new Gate({ name: 'CNOT', target: 0, controls: [{ row: 4, on: true }] }), 4, /row 4/);
  strictEqual(new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'H', target: 1 }))] }).numQubits, 2);
});

test('Circuit.withRows refuses to shrink below a used row and withColumnAt revalidates', () => {
  const gate = new Gate({ name: 'H', target: 2 });
  const circuit = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [gate] })] });
  let error = null;
  try { circuit.withRows(2); } catch (e) { error = e; }
  strictEqual(error instanceof RangeError && /row 2/.test(error.message), true);
  strictEqual(circuit.withRows(5).numQubits, 5);
  error = null;
  try { circuit.withColumnAt(0, new GateColumn({ gates: [new Gate({ name: 'X', target: 3 })] })); } catch (e) { error = e; }
  strictEqual(error instanceof RangeError, true);
});
