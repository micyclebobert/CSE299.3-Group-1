import { test } from 'node:test';
import { strictEqual, throws, ok, deepStrictEqual } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { groupIntoSubcircuit, subcircuitClosure } from '../../src/circuit/_circuitGroup.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { layoutConflicts, widthTable } from '../../src/circuit/_boxLayout.js';
import '../../src/_main.js';

const col = (...gates) => new GateColumn({ gates });
const bell = () => new Circuit({
  numQubits: 4,
  columns: [
    col(new Gate({ name: 'H', target: 1 }), new Gate({ name: 'X', target: 3 })),
    col(new Gate({ name: 'CNOT', target: 2, controls: [{ row: 1, on: true }] })),
    col(new Gate({ name: 'Z', target: 0 })),
  ],
});

test('groups a rectangle into a named box and defines it', () => {
  const { circuit, definition, box } = groupIntoSubcircuit(bell(), { column0: 0, column1: 1, row0: 1, row1: 2 }, 'Entangle');
  deepStrictEqual(box, { column: 0, row: 1, rowSpan: 2 });
  strictEqual(definition.numQubits, 2);
  strictEqual(definition.columns.length, 2);
  strictEqual(definition.columns[0].gates[0].target, 0);
  strictEqual(definition.columns[1].gates[0].target, 1);
  deepStrictEqual(definition.columns[1].gates[0].controls, [{ row: 0, on: true }]);
  strictEqual(circuit.subcircuits.Entangle, definition);
  const g = circuit.columns[0].gates.find((x) => x.subcircuit === 'Entangle');
  strictEqual(g.target, 1);
  strictEqual(g.rowSpan, 2);
  ok(circuit.columns[0].gates.some((x) => x.name === 'X'), 'outside gate kept');
  strictEqual(circuit.columns[1].gates.length, 0);
});

test('grouping preserves behaviour: flattening matches the original instruction count', () => {
  const original = flattenCircuit(bell()).length;
  const { circuit } = groupIntoSubcircuit(bell(), { column0: 0, column1: 1, row0: 1, row1: 2 }, 'E');
  strictEqual(flattenCircuit(circuit).length, original);
});

test('selection is tightened to the gates it holds', () => {
  const { box } = groupIntoSubcircuit(bell(), { column0: 0, column1: 2, row0: 0, row1: 2 }, 'T');
  strictEqual(box.rowSpan, 3);
  const tight = groupIntoSubcircuit(bell(), { column0: 0, column1: 2, row0: 1, row1: 2 }, 'T');
  strictEqual(tight.box.rowSpan, 2);
});

test('refuses straddling gates, empty selections, bad names and rects', () => {
  throws(() => groupIntoSubcircuit(bell(), { column0: 0, column1: 1, row0: 2, row1: 2 }, 'S'), /outside the selection/);
  throws(() => groupIntoSubcircuit(bell(), { column0: 2, column1: 2, row0: 1, row1: 2 }, 'S'), /no gates/);
  throws(() => groupIntoSubcircuit(bell(), { column0: 0, column1: 0, row0: 1, row1: 1 }, '  '), /name/);
  throws(() => groupIntoSubcircuit(bell(), { column0: 0, column1: 9, row0: 0, row1: 1 }, 'S'), RangeError);
  const { circuit } = groupIntoSubcircuit(bell(), { column0: 0, column1: 0, row0: 1, row1: 1 }, 'S');
  throws(() => groupIntoSubcircuit(circuit, { column0: 0, column1: 0, row0: 3, row1: 3 }, 'S'), /already exists/);
});

test('nested boxes carry their definitions into the new subcircuit', () => {
  const first = groupIntoSubcircuit(bell(), { column0: 0, column1: 0, row0: 1, row1: 1 }, 'Inner').circuit;
  const outer = groupIntoSubcircuit(first, { column0: 0, column1: 1, row0: 1, row1: 2 }, 'Outer');
  ok(outer.definition.subcircuits.Inner);
  deepStrictEqual(Object.keys(outer.circuit.subcircuits).sort(), ['Inner', 'Outer']);
  deepStrictEqual(Object.keys(subcircuitClosure(outer.circuit.subcircuits, ['Outer'])).sort(), ['Inner', 'Outer']);
});

test('subcircuit names matching Object.prototype keys are handled', () => {
  const g1 = groupIntoSubcircuit(bell(), { column0: 2, column1: 2, row0: 0, row1: 0 }, 'toString');
  const g2 = groupIntoSubcircuit(g1.circuit, { column0: 2, column1: 2, row0: 0, row1: 0 }, 'Outer');
  ok(g2.circuit.subcircuits.toString);
  ok(subcircuitClosure(g2.circuit.subcircuits, ['Outer']).toString);
  flattenCircuit(g2.circuit);
});

const amplitudes = (circuit) => {
  const sv = evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
  const out = [];
  for (let i = 0; i < 2 ** circuit.numQubits; i++) out.push(sv.getRe(i), sv.getIm(i));
  return out;
};
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-12);

test('grouping while other gates stay beside the selection yields a valid expanded box with the same state', () => {
  const original = new Circuit({
    numQubits: 3,
    columns: [
      col(new Gate({ name: 'H', target: 0 }), new Gate({ name: 'X', target: 2 })),
      col(new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }), new Gate({ name: 'H', target: 2 })),
      col(new Gate({ name: 'Z', target: 2 })),
    ],
  });
  const { circuit, box } = groupIntoSubcircuit(original, { column0: 0, column1: 1, row0: 0, row1: 1 }, 'Pair');
  const placed = circuit.columns[box.column].gates.find((g) => g.subcircuit === 'Pair');
  strictEqual(placed.expanded, true);
  strictEqual(layoutConflicts(circuit.columns, widthTable(circuit.subcircuits)).length, 0);
  ok(same(amplitudes(original), amplitudes(circuit)));
});

test('grouping a selection that makes a later gate overlap inserts room and preserves the state', () => {
  const original = new Circuit({
    numQubits: 3,
    columns: [
      col(new Gate({ name: 'H', target: 0 }), new Gate({ name: 'X', target: 2 })),
      col(new Gate({ name: 'H', target: 0 })),
      col(new Gate({ name: 'CNOT', target: 2, controls: [{ row: 0, on: true }] })),
    ],
  });
  const { circuit } = groupIntoSubcircuit(original, { column0: 0, column1: 1, row0: 0, row1: 0 }, 'Two');
  ok(circuit.columns.some((c) => c.gates.some((g) => g.subcircuit === 'Two' && g.expanded)));
  ok(same(amplitudes(original), amplitudes(circuit)));
});

test('grouping with no outside gates yields a collapsed box', () => {
  const alone = new Circuit({
    numQubits: 2,
    columns: [col(new Gate({ name: 'H', target: 0 })), col(new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }))],
  });
  const { circuit, box } = groupIntoSubcircuit(alone, { column0: 0, column1: 1, row0: 0, row1: 1 }, 'All');
  strictEqual(circuit.columns[box.column].gates.find((g) => g.subcircuit === 'All').expanded, false);
  ok(same(amplitudes(alone), amplitudes(circuit)));
  const single = groupIntoSubcircuit(bell(), { column0: 0, column1: 0, row0: 1, row1: 1 }, 'One');
  strictEqual(single.circuit.columns[0].gates.find((g) => g.subcircuit === 'One').expanded, false);
});
