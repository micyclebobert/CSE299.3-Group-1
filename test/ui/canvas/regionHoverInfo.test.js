import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { controlHoverInfo, rulerHoverInfo, rowLabelHoverInfo, armedCellHoverInfo, cellRegionInfo } from '../../../src/ui/canvas/regionHoverInfo.js';

test('control and anti-control dots explain their polarity', () => {
  const owner = { name: 'X', target: 2 };
  ok(/\|1⟩/.test(controlHoverInfo(owner, { row: 0, on: true }, 0, 'X').description));
  const anti = controlHoverInfo(owner, { row: 1, on: false }, 0, 'X');
  ok(/\|0⟩/.test(anti.description) && /Anti/.test(anti.title));
});

test('ruler, row label and armed cell text mention their target', () => {
  ok(/breakpoint/.test(rulerHoverInfo('breakpoint', 2).description));
  ok(/Column 3/.test(rulerHoverInfo('number', 2).title));
  ok(/row 4/.test(rowLabelHoverInfo(4).description));
  ok(/H/.test(armedCellHoverInfo({ name: 'H' }, { column: 0, row: 1 }).description));
});

test('cellRegionInfo finds control dots, armed empty cells, and nothing otherwise', () => {
  const circuit = { numQubits: 3, columns: [{ gates: [{ name: 'X', target: 0, controls: [{ row: 2, on: true }] }] }] };
  ok(/Control/.test(cellRegionInfo(circuit, { column: 0, row: 2 }, null).title));
  strictEqual(cellRegionInfo(circuit, { column: 0, row: 1 }, null), null);
  ok(cellRegionInfo(circuit, { column: 0, row: 1 }, { name: 'H' }));
  strictEqual(cellRegionInfo(circuit, { column: 0, row: 9 }, { name: 'H' }), null);
});
