// =============================================================================
// test/circuit/Subcircuit.test.js
// -----------------------------------------------------------------------------
// Subcircuit boxes across Gate, GateColumn, Circuit, Serializer and Evaluator.
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual, throws } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { toJson, fromJson, SerializerError } from '../../src/circuit/Serializer.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import '../../src/_main.js';

const col = (...gates) => new GateColumn({ gates });
const H = (t) => new Gate({ name: 'H', target: t });
const CNOT = (c, t) => new Gate({ name: 'CNOT', target: t, controls: [{ row: c, on: true }] });
const box = (name, target, rowSpan) => new Gate({ subcircuit: name, target, rowSpan });
const bell = () => new Circuit({ numQubits: 2, columns: [col(H(0)), col(CNOT(0, 1))] });

test('Gate: rowSpan and subcircuit default, validate and compare', () => {
  const plain = H(0);
  strictEqual(plain.rowSpan, 1);
  strictEqual(plain.subcircuit, undefined);
  const b = box('Bell', 1, 2);
  strictEqual(b.name, 'Bell');
  strictEqual(b.rowSpan, 2);
  ok(b.isEqualTo(box('Bell', 1, 2)));
  ok(!b.isEqualTo(box('Bell', 1, 3)));
  ok(!b.isEqualTo(box('Other', 1, 2)));
  strictEqual(b.toDescriptor().subcircuit, 'Bell');
  strictEqual(b.toDescriptor().rowSpan, 2);
  throws(() => new Gate({ name: 'H', target: 0, rowSpan: 2 }));
  throws(() => new Gate({ subcircuit: 'B', target: 0, rowSpan: 0 }));
  throws(() => new Gate({ subcircuit: 'B', target: 0, rowSpan: 2, controls: [{ row: 3, on: true }] }));
});

test('Gate.rows covers every spanned row', () => {
  strictEqual(box('B', 1, 3).rows.join(','), '1,2,3');
  strictEqual(CNOT(0, 2).rows.join(','), '2,0');
});

test('GateColumn: rows are disjoint across a span', () => {
  throws(() => col(box('B', 0, 3), H(2)), /more than one gate/);
  throws(() => col(box('B', 0, 3), CNOT(3, 1)), /more than one gate/);
  ok(col(box('B', 0, 2), H(2)));
});

test('Circuit: missing reference, rowSpan mismatch and overflow are rejected', () => {
  throws(() => new Circuit({ numQubits: 2, columns: [col(box('Bell', 0, 2))] }), /not defined/);
  throws(() => new Circuit({ numQubits: 3, columns: [col(box('Bell', 0, 3))], subcircuits: { Bell: bell() } }), /spans 3 rows/);
  throws(() => new Circuit({ numQubits: 2, columns: [col(box('Bell', 1, 2))], subcircuits: { Bell: bell() } }), /past the last/);
});

test('Circuit: a real A -> B -> A cycle is rejected with the cycle message', () => {
  // Each Circuit is immutable, so a cycle can only appear through name aliasing:
  // the outer table maps 'A' to a circuit that uses B, and 'B' to one that uses (the other) A.
  const leaf = new Circuit({ numQubits: 1, columns: [col(H(0))] });
  const b = new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: leaf } });
  const a = new Circuit({ numQubits: 1, columns: [col(box('B', 0, 1))], subcircuits: { B: b, A: leaf } });
  throws(
    () => new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: a, B: b } }),
    (e) => e instanceof Error && /Subcircuit cycle detected through '(A|B)'/.test(e.message),
  );
  // Self-reference: 'A' defined as a circuit that uses 'A'.
  const selfUse = new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: leaf } });
  throws(
    () => new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: selfUse } }),
    /Subcircuit cycle detected through 'A'/,
  );
  // The same definitions without aliasing are acyclic and accepted.
  ok(new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: new Circuit({ numQubits: 1, columns: [col(box('B', 0, 1))], subcircuits: { B: leaf } }), B: leaf } }));
});

test('Circuit: a table entry whose own dependency is missing from the table is rejected', () => {
  const leaf = new Circuit({ numQubits: 1, columns: [col(H(0))] });
  const a = new Circuit({ numQubits: 1, columns: [col(box('Y', 0, 1))], subcircuits: { Y: leaf } });
  // 'A' carries its own table, but the outer table does not list 'Y'.
  throws(
    () => new Circuit({ numQubits: 1, columns: [col(box('A', 0, 1))], subcircuits: { A: a } }),
    /Subcircuit 'A' uses undefined subcircuit 'Y'/,
  );
});

test('Circuit: withSubcircuits swaps the table and revalidates', () => {
  const c = new Circuit({ numQubits: 2, columns: [col(box('Bell', 0, 2))], subcircuits: { Bell: bell() } });
  const other = new Circuit({ numQubits: 2, columns: [col(H(1))] });
  const swapped = c.withSubcircuits({ Bell: other });
  ok(swapped.subcircuits.Bell.isEqualTo(other));
  ok(!swapped.isEqualTo(c));
  strictEqual(c.subcircuits.Bell.columns.length, 2);
  throws(() => c.withSubcircuits({}), /'Bell' is not defined/);
  throws(() => c.withSubcircuits({ Bell: new Circuit({ numQubits: 3, columns: [] }) }), /spans 2 rows but is defined with 3/);
  throws(() => c.withSubcircuits({ Bell: {} }), /must be a Circuit instance/);
});

test('Circuit: Object.prototype names are ordinary keys in the table', () => {
  const leaf = new Circuit({ numQubits: 1, columns: [col(H(0))] });
  for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    throws(() => new Circuit({ numQubits: 1, columns: [col(box(name, 0, 1))] }), /not defined/);
    const c = new Circuit({ numQubits: 1, columns: [col(box(name, 0, 1))], subcircuits: Object.fromEntries([[name, leaf]]) });
    strictEqual(Object.keys(c.subcircuits).join(), name);
    strictEqual(Object.getPrototypeOf(c.subcircuits), null);
    ok(Math.abs(evaluate(scheduleColumns(flattenCircuit(c)), 1).getRe(0) - Math.SQRT1_2) < 1e-12);
  }
});

test('Flatten: nesting of 32 levels expands, 33 levels throws the depth error', () => {
  // def(k) holds k nested boxes: def(k) = [box L(k-1)] with L(k-1) = def(k-1), def(0) = [H].
  const def = (levels) => {
    let current = new Circuit({ numQubits: 1, columns: [col(H(0))] });
    for (let i = 0; i < levels; i++) {
      current = new Circuit({
        numQubits: 1,
        columns: [col(box(`L${i}`, 0, 1))],
        subcircuits: { ...current.subcircuits, [`L${i}`]: current },
      });
    }
    return current;
  };
  const ok32 = flattenCircuit(def(32));
  strictEqual(ok32.length, 1);
  strictEqual(ok32[0].gateId, 'H');
  strictEqual(ok32[0].subcircuit.split('/').length, 32);
  throws(() => flattenCircuit(def(33)), /Subcircuit nesting deeper than 32 levels/);
});

test('Flatten: an empty circuit flattens to no instructions and an empty schedule', () => {
  const empty = new Circuit({ numQubits: 3, columns: [] });
  strictEqual(flattenCircuit(empty).length, 0);
  strictEqual(scheduleColumns(flattenCircuit(empty)).length, 0);
  strictEqual(flattenCircuit(new Circuit({ numQubits: 2, columns: [col(), col()] })).length, 0);
});

test('Circuit: table survives withRows, withColumnAt and withColumns and joins equality', () => {
  const c = new Circuit({ numQubits: 2, columns: [col(box('Bell', 0, 2))], subcircuits: { Bell: bell() } });
  ok(c.withRows(3).subcircuits.Bell);
  ok(c.withColumnAt(1, col()).subcircuits.Bell);
  ok(c.withColumns([]).subcircuits.Bell);
  ok(c.isEqualTo(new Circuit({ numQubits: 2, columns: [col(box('Bell', 0, 2))], subcircuits: { Bell: bell() } })));
  const other = new Circuit({ numQubits: 2, columns: [col(box('Bell', 0, 2))], subcircuits: { Bell: new Circuit({ numQubits: 2, columns: [col(H(0))] }) } });
  ok(!c.isEqualTo(other));
});

test('a Bell box gives the same state vector as inlined Bell', () => {
  const boxed = new Circuit({ numQubits: 3, columns: [col(box('Bell', 1, 2))], subcircuits: { Bell: bell() } });
  const inlined = new Circuit({ numQubits: 3, columns: [col(H(1)), col(CNOT(1, 2))] });
  const run = (c) => evaluate(scheduleColumns(flattenCircuit(c)), 3);
  const a = run(boxed);
  const b = run(inlined);
  for (let i = 0; i < 8; i++) {
    ok(Math.abs(a.getRe(i) - b.getRe(i)) < 1e-12);
    ok(Math.abs(a.getIm(i) - b.getIm(i)) < 1e-12);
  }
});

test('Serializer round-trips nested boxes and exports only used definitions', () => {
  const mid = new Circuit({ numQubits: 3, columns: [col(box('Bell', 1, 2))], subcircuits: { Bell: bell() } });
  const unused = new Circuit({ numQubits: 1, columns: [col(H(0))] });
  const c = new Circuit({
    numQubits: 4,
    columns: [col(box('Mid', 1, 3))],
    subcircuits: { Mid: mid, Bell: bell(), Unused: unused },
  });
  const json = toJson(c);
  const doc = JSON.parse(json);
  strictEqual(Object.keys(doc.subcircuits).sort().join(','), 'Bell,Mid');
  strictEqual(doc.version, 1);
  const back = fromJson(json);
  ok(back.isEqualTo(new Circuit({ numQubits: 4, columns: c.columns, subcircuits: { Mid: mid, Bell: bell() } })));
  strictEqual(toJson(back), json);
});

test('Serializer rejects bad box references', () => {
  const base = { format: 'simqc-circuit', version: 1, bitOrder: 'little-endian' };
  const def = { numQubits: 2, columns: [[{ gate: 'H', target: 0 }]] };
  throws(() => fromJson(JSON.stringify({ ...base, numQubits: 2, columns: [[{ subcircuit: 'X', target: 0, rowSpan: 2 }]] })), SerializerError);
  throws(() => fromJson(JSON.stringify({ ...base, numQubits: 2, subcircuits: { X: def }, columns: [[{ subcircuit: 'X', target: 0, rowSpan: 1 }]] })), /rowSpan/);
  throws(() => fromJson(JSON.stringify({ ...base, numQubits: 2, subcircuits: { X: def }, columns: [[{ subcircuit: 'X', target: 1, rowSpan: 2 }]] })), /past the last/);
  throws(() => fromJson(JSON.stringify({ ...base, numQubits: 2, subcircuits: { X: def }, columns: [[{ subcircuit: 'X', target: 0, rowSpan: 2, extra: 1 }]] })), /unexpected field/);
  const cyc = {
    A: { numQubits: 1, columns: [[{ subcircuit: 'B', target: 0, rowSpan: 1 }]] },
    B: { numQubits: 1, columns: [[{ subcircuit: 'A', target: 0, rowSpan: 1 }]] },
  };
  throws(() => fromJson(JSON.stringify({ ...base, numQubits: 1, subcircuits: cyc, columns: [[{ subcircuit: 'A', target: 0, rowSpan: 1 }]] })), /cycle/);
});
