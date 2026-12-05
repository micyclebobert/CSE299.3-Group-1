import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'assert';
import { hitTest, bandCells, gateAt, gridDims } from '../../src/editor/hitTest.js';
import { gridGeometry as g } from '../../src/editor/gridGeometry.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';

const dims = { numQubits: 3, numColumns: 5 };

test('cell centres hit their own cell', () => {
  for (let column = 0; column < dims.numColumns; column++) {
    for (let row = 0; row < dims.numQubits; row++) {
      const p = g.cellCenter(column, row);
      deepStrictEqual(hitTest(p.x, p.y, dims), { region: 'cell', column, row });
    }
  }
});

test('ruler, row labels, corner and empty space are told apart', () => {
  const c2 = g.cellCenter(2, 0);
  deepStrictEqual(hitTest(c2.x, 5, dims), { region: 'ruler', zone: 'breakpoint', column: 2 });
  deepStrictEqual(hitTest(10, 5, dims), { region: 'corner' });
  deepStrictEqual(hitTest(10, g.cellCenter(0, 1).y, dims), { region: 'rowLabel', row: 1 });
  strictEqual(hitTest(10, g.cellCenter(0, 7).y, dims).region, 'empty');
  strictEqual(hitTest(g.cellCenter(9, 0).x, g.cellCenter(9, 0).y, dims).region, 'empty');
  strictEqual(hitTest(g.cellCenter(0, 0).x, g.cellCenter(0, 3).y, dims).region, 'empty');
});

test('bandCells covers intersected cells, clamps to dims, null outside', () => {
  const a = g.cellCenter(1, 0);
  const b = g.cellCenter(2, 1);
  deepStrictEqual(bandCells({ x0: a.x, y0: a.y, x1: b.x, y1: b.y }, dims), { column0: 1, column1: 2, row0: 0, row1: 1 });
  deepStrictEqual(bandCells({ x0: b.x, y0: b.y, x1: a.x, y1: a.y }, dims), { column0: 1, column1: 2, row0: 0, row1: 1 });
  deepStrictEqual(bandCells({ x0: 0, y0: 0, x1: 9999, y1: 9999 }, dims), { column0: 0, column1: 4, row0: 0, row1: 2 });
  strictEqual(bandCells({ x0: 0, y0: 0, x1: 10, y1: 10 }, dims), null);
  const gap = g.labelGutter + g.colWidth + 2;
  strictEqual(bandCells({ x0: gap, y0: a.y, x1: gap + 2, y1: a.y }, dims), null);
});

const body = new Circuit({ numQubits: 2, columns: [0, 1, 2].map(() => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })) });
const expandedAt = (column) => {
  const columns = Array.from({ length: column + 1 }, () => new GateColumn({ gates: [] }));
  columns[column] = new GateColumn({ gates: [new Gate({ subcircuit: 'B', target: 1, rowSpan: 2, expanded: true })] });
  return new Circuit({ numQubits: 3, columns, subcircuits: { B: body } });
};

test('every span cell of an expanded box hits the box, with its anchor column', () => {
  const circuit = expandedAt(1);
  const d = gridDims(circuit);
  for (let column = 1; column <= 3; column++) {
    for (const row of [1, 2]) {
      const p = g.cellCenter(column, row);
      const hit = hitTest(p.x, p.y, d);
      strictEqual(hit.region, 'cell');
      strictEqual(hit.gate.subcircuit, 'B');
      strictEqual(hit.anchor, 1);
    }
  }
  const outside = g.cellCenter(2, 0);
  strictEqual(hitTest(outside.x, outside.y, d).gate, undefined);
  strictEqual(gateAt(circuit, 3, 0), null);
});

test('gridDims extends past the last stored column and honours the minimum', () => {
  const circuit = expandedAt(1);
  strictEqual(gridDims(circuit).numColumns, circuit.columns.length + 2);
  strictEqual(gridDims(circuit, 9).numColumns, 9);
  const past = g.cellCenter(circuit.columns.length + 1, 1);
  strictEqual(hitTest(past.x, past.y, gridDims(circuit)).region, 'cell');
  strictEqual(hitTest(past.x, past.y, { numQubits: 3, numColumns: circuit.columns.length }).region, 'empty');
});
