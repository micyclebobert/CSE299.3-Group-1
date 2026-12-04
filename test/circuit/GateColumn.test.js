// GateColumn.test.js - Tests for Gate and GateColumn classes
// Mirrors src/circuit/GateColumn.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual } from 'assert';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';

test('Gate constructor creates gate with valid name, target, controls', () => {
  const gate = new Gate({ name: 'H', target: 0 });
  strictEqual(gate.name, 'H');
  strictEqual(gate.target, 0);
  strictEqual(gate.controls.length, 0);
});

test('Gate constructor throws on empty name', () => {
  let threw = false;
  try { new Gate({ name: '', target: 0 }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate constructor throws on negative target', () => {
  let threw = false;
  try { new Gate({ name: 'H', target: -1 }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate constructor throws on non-array controls', () => {
  let threw = false;
  try { new Gate({ name: 'H', target: 0, controls: 'invalid' }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate constructor throws on invalid control row', () => {
  let threw = false;
  try { new Gate({ name: 'H', target: 0, controls: [{ row: -1, on: true }] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate constructor throws on invalid control on (not boolean)', () => {
  let threw = false;
  try { new Gate({ name: 'H', target: 0, controls: [{ row: 0, on: 'yes' }] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate defensive copy: original controls array not reflected in gate', () => {
  const controls = [{ row: 0, on: true }];
  const gate = new Gate({ name: 'CNOT', target: 1, controls });
  // Modifying original should NOT affect gate's stored controls
  controls.push({ row: 1, on: false });
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 0);
});

test('Gate name getter returns gate name', () => {
  const gate = new Gate({ name: 'X', target: 0 });
  strictEqual(gate.name, 'X');
});

test('Gate target getter returns gate target', () => {
  const gate = new Gate({ name: 'H', target: 5 });
  strictEqual(gate.target, 5);
});

test('Gate controls getter returns frozen controls array', () => {
  const gate = new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] });
  strictEqual(gate.controls.length, 1);
  strictEqual(gate.controls[0].row, 0);
  strictEqual(gate.controls[0].on, true);
});

test('Gate toDescriptor emits object without controls when empty', () => {
  const gate = new Gate({ name: 'H', target: 0 });
  const desc = gate.toDescriptor();
  strictEqual(desc.name, 'H');
  strictEqual(desc.target, 0);
  strictEqual('controls' in desc, false);
});

test('Gate toDescriptor emits object with controls when present', () => {
  const gate = new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] });
  const desc = gate.toDescriptor();
  strictEqual(desc.name, 'CNOT');
  strictEqual(desc.target, 1);
  strictEqual(desc.controls.length, 1);
  strictEqual(desc.controls[0].row, 0);
  strictEqual(desc.controls[0].on, true);
});

test('Gate isEqualTo returns true for identical gates', () => {
  const gate1 = new Gate({ name: 'H', target: 0 });
  const gate2 = new Gate({ name: 'H', target: 0 });
  strictEqual(gate1.isEqualTo(gate2), true);
});

test('Gate isEqualTo returns false when name differs', () => {
  const gate1 = new Gate({ name: 'H', target: 0 });
  const gate2 = new Gate({ name: 'X', target: 0 });
  strictEqual(gate1.isEqualTo(gate2), false);
});

test('Gate isEqualTo returns false when target differs', () => {
  const gate1 = new Gate({ name: 'H', target: 0 });
  const gate2 = new Gate({ name: 'H', target: 1 });
  strictEqual(gate1.isEqualTo(gate2), false);
});

test('Gate isEqualTo returns false when controls differ', () => {
  const gate1 = new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] });
  const gate2 = new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: false }] });
  strictEqual(gate1.isEqualTo(gate2), false);
});

test('Gate isEqualTo returns false when controls length differs', () => {
  const gate1 = new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] });
  const gate2 = new Gate({ name: 'CNOT', target: 1 });
  strictEqual(gate1.isEqualTo(gate2), false);
});

test('Gate isEqualTo returns false when not a Gate instance', () => {
  const gate = new Gate({ name: 'H', target: 0 });
  strictEqual(gate.isEqualTo('not a gate'), false);
  strictEqual(gate.isEqualTo(null), false);
});

test('GateColumn constructor creates gate column with valid gates', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  strictEqual(column.gates.length, 1);
});

test('GateColumn constructor throws when gates is not an array', () => {
  let threw = false;
  try { new GateColumn({ gates: 'invalid' }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('GateColumn constructor throws when gate is not a Gate instance', () => {
  let threw = false;
  try { new GateColumn({ gates: [{ name: 'H', target: 0 }] }); }
  catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('GateColumn gates getter returns stored gates', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] });
  strictEqual(column.gates.length, 1);
});

test('GateColumn isEqualTo returns true for identical gate columns', () => {
  const column1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const column2 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  strictEqual(column1.isEqualTo(column2), true);
});

test('GateColumn isEqualTo returns false when gates length differs', () => {
  const column1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const column2 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 }), new Gate({ name: 'X', target: 1 })] });
  strictEqual(column1.isEqualTo(column2), false);
});

test('GateColumn isEqualTo returns false when gates differ', () => {
  const column1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const column2 = new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] });
  strictEqual(column1.isEqualTo(column2), false);
});

test('GateColumn isEqualTo returns false when not a GateColumn instance', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  strictEqual(column.isEqualTo('not a column'), false);
  strictEqual(column.isEqualTo(null), false);
});

test('GateColumn throws when two gates share the same target row (intra-column disjointness)', () => {
  let threw = false;
  try {
    new GateColumn({ gates: [
      new Gate({ name: 'H', target: 0 }),
      new Gate({ name: 'X', target: 0 }),
    ] });
  } catch (e) { threw = e instanceof Error; }
  strictEqual(threw, true);
});

test('GateColumn throws when gates share a row via target and control', () => {
  let threw = false;
  try {
    new GateColumn({ gates: [
      new Gate({ name: 'X', target: 0, controls: [{ row: 1, on: true }] }),
      new Gate({ name: 'Z', target: 1, controls: [{ row: 0, on: true }] }),
    ] });
  } catch (e) { threw = e instanceof Error; }
  strictEqual(threw, true);
});

test('Gate target2 getter returns target2 when set', () => {
  const gate = new Gate({ name: 'SWAP', target: 0, target2: 1 });
  strictEqual(gate.target2, 1);
});

test('Gate target2 is undefined when not set', () => {
  const gate = new Gate({ name: 'H', target: 0 });
  strictEqual(gate.target2, undefined);
});

test('Gate constructor throws when target2 equals target', () => {
  let threw = false;
  try { new Gate({ name: 'SWAP', target: 0, target2: 0 }); } catch { threw = true; }
  strictEqual(threw, true);
});

test('Gate constructor throws on negative target2', () => {
  let threw = false;
  try { new Gate({ name: 'SWAP', target: 0, target2: -1 }); } catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate constructor throws on non-integer target2', () => {
  let threw = false;
  try { new Gate({ name: 'SWAP', target: 0, target2: 1.5 }); } catch (e) { threw = e instanceof TypeError; }
  strictEqual(threw, true);
});

test('Gate isEqualTo returns false when target2 differs', () => {
  const gate1 = new Gate({ name: 'SWAP', target: 0, target2: 1 });
  const gate2 = new Gate({ name: 'SWAP', target: 0, target2: 2 });
  strictEqual(gate1.isEqualTo(gate2), false);
});

test('Gate toDescriptor includes target2 when set', () => {
  const gate = new Gate({ name: 'SWAP', target: 0, target2: 1 });
  const desc = gate.toDescriptor();
  strictEqual(desc.target2, 1);
});

test('Gate toDescriptor omits target2 when undefined', () => {
  const gate = new Gate({ name: 'H', target: 0 });
  const desc = gate.toDescriptor();
  strictEqual('target2' in desc, false);
});

test('GateColumn defensive copy: original gates array not reflected in column', () => {
  const gates = [new Gate({ name: 'H', target: 0 })];
  const column = new GateColumn({ gates });
  gates.push(new Gate({ name: 'X', target: 1 }));
  strictEqual(column.gates.length, 1);
  strictEqual(column.gates[0].name, 'H');
});

test('GateColumn gates getter returns frozen array', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  let threw = false;
  try { column.gates.push(new Gate({ name: 'X', target: 1 })); } catch { threw = true; }
  strictEqual(threw, true);
});
test('Gate rejects control == target, duplicate controls and control == target2 with a distinct-rows message', () => {
  const rows = /rows must be distinct/;
  const bad = (spec) => {
    let error = null;
    try { new Gate(spec); } catch (e) { error = e; }
    strictEqual(error instanceof Error && rows.test(error.message), true, `expected distinct-rows error for ${JSON.stringify(spec)}`);
  };
  bad({ name: 'X', target: 1, controls: [{ row: 1, on: true }] });
  bad({ name: 'X', target: 2, controls: [{ row: 0, on: true }, { row: 0, on: false }] });
  bad({ name: 'SWAP', target: 0, target2: 1, controls: [{ row: 1, on: true }] });
  strictEqual(new Gate({ name: 'X', target: 2, controls: [{ row: 0, on: true }, { row: 1, on: false }] }).controls.length, 2);
});

test('Gate rejects non-finite thetaRad with a finite-number message', () => {
  for (const thetaRad of [NaN, Infinity, -Infinity]) {
    let error = null;
    try { new Gate({ name: 'Rz', target: 0, thetaRad }); } catch (e) { error = e; }
    strictEqual(error instanceof TypeError && /finite number/.test(error.message), true);
  }
});

test('Gate control objects are frozen', () => {
  const g = new Gate({ name: 'X', target: 0, controls: [{ row: 1, on: true }] });
  strictEqual(Object.isFrozen(g.controls[0]), true);
  let threw = false;
  try { g.controls[0].row = 0; } catch { threw = true; }
  strictEqual(threw, true);
  strictEqual(g.controls[0].row, 1);
});
