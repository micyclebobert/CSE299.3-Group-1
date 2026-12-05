import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { widthTable } from '../../src/circuit/_boxLayout.js';
import { subcircuitBoxItems } from '../../src/canvas/subcircuitBoxItems.js';
import { gridGeometry as G } from '../../src/editor/gridGeometry.js';
import { theme } from '../../src/ui/style/theme.js';

const body = new Circuit({ numQubits: 2, columns: [0, 1].map(() => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })) });
const widthOf = widthTable({ B: body });
const id = (v) => v;
const k = (over = {}) => ({
  x: 100, cw: G.colWidth, cg: G.colGap, widthOf, rh: G.rowHeight, rg: G.rowGap, txfX: id, txfY: id, txfW: id, txfH: id,
  selectedCol: null, selectedRow: null, hoverCol: null, hoverRow: null, conflictSet: new Set(), theme, c: 0, ...over,
});

test('expanded box width covers its span and pins sit at its far end', () => {
  const [box, ...pins] = subcircuitBoxItems(new Gate({ subcircuit: 'B', target: 0, rowSpan: 2, expanded: true }), k());
  strictEqual(box.w, 2 * G.colPitch - G.colGap);
  strictEqual(box.span, 2);
  strictEqual(box.steps, 2);
  ok(pins.filter((p) => p.side === 'right').every((p) => p.x1 === 100 + box.w));
  ok(pins.filter((p) => p.side === 'left').every((p) => p.x2 === 100));
});

test('collapsed box is one column wide with a steps badge', () => {
  const [box] = subcircuitBoxItems(new Gate({ subcircuit: 'B', target: 0, rowSpan: 2 }), k());
  strictEqual(box.w, G.colWidth);
  strictEqual(box.badge, '2 steps');
});
