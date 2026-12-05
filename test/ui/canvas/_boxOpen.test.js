import { test } from 'node:test';
import { deepStrictEqual } from 'assert';
import { initBoxOpen } from '../../../src/ui/canvas/_boxOpen.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';

const inner = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
const circuit = new Circuit({
  numQubits: 3,
  columns: [new GateColumn({ gates: [new Gate({ subcircuit: 'Pair', target: 1, rowSpan: 2 })] }), new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })],
  subcircuits: { Pair: inner },
});

function setup(over = {}) {
  const calls = [];
  const app = { currentCircuit: circuit, getSelectedEntry: () => null, editSubcircuit: (n) => calls.push(n), ...over };
  let handler = null;
  initBoxOpen(app, { addEventListener: (t, fn) => { if (t === 'dblclick') handler = fn; } }, new Interaction(), (ev) => ev.cell);
  return { calls, dbl: (cell) => handler({ cell }) };
}

test('double-clicking any row a box covers opens its subcircuit', () => {
  const { calls, dbl } = setup();
  dbl({ column: 0, row: 1 });
  dbl({ column: 0, row: 2 });
  deepStrictEqual(calls, ['Pair', 'Pair']);
});

test('double-clicking a plain gate or an empty cell opens nothing', () => {
  const { calls, dbl } = setup();
  dbl({ column: 1, row: 0 });
  dbl({ column: 0, row: 0 });
  dbl({ column: 9, row: 0 });
  deepStrictEqual(calls, []);
});

test('an armed palette entry suppresses the open, so a double-click never opens and places', () => {
  const { calls, dbl } = setup({ getSelectedEntry: () => ({ name: 'H' }) });
  dbl({ column: 0, row: 1 });
  deepStrictEqual(calls, []);
});

test('double-clicking a span cell of an expanded box opens it, including past the stored columns', () => {
  const three = new Circuit({ numQubits: 2, columns: [0, 1, 2].map(() => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })) });
  const wide = new Circuit({
    numQubits: 3,
    columns: [new GateColumn({ gates: [new Gate({ subcircuit: 'Tri', target: 1, rowSpan: 2, expanded: true })] })],
    subcircuits: { Tri: three },
  });
  const { calls, dbl } = setup({ currentCircuit: wide });
  dbl({ column: 2, row: 2 });
  dbl({ column: 1, row: 1 });
  dbl({ column: 2, row: 0 });
  deepStrictEqual(calls, ['Tri', 'Tri']);
});
